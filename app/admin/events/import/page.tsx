'use client';

import React, { useState } from 'react';
import { parsePdfForPreviewAction, saveImportedEventsAction } from './actions';
import { CalendarEvent } from '@/app/types';
import {
  DocumentArrowUpIcon,
  ExclamationCircleIcon,
  TrashIcon,
  PlusIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import Badge from '@/app/components/ui/Badge';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminSection from '../../components/AdminSection';
import { adminRowActionClass } from '../../components/AdminRowActions';
import { adminCheckboxClass } from '../../components/admin-field-classes';
import {
  adminBandClass,
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTextLinkClass,
  adminThClass,
  adminTheadClass,
} from '../../components/admin-ui';
import { toast } from 'sonner';
import { classifyTraceLink, isBlockingTraceLink } from '@/app/lib/trace-link-validation';

/** Compact cells: the preview edits eight fields a row. */
const previewThClass = cn(adminThClass, 'px-3');
const previewTdClass = 'px-3 py-2';
const cellInputClass =
  'w-full rounded-sm border border-line bg-white px-2.5 py-1.5 text-xs text-ink transition-colors duration-150 focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night dark:text-snow';

interface PreviewEventItem extends CalendarEvent {
  selected: boolean;
}

export default function ImportEventsPage() {
  const [step, setStep] = useState<'upload' | 'preview' | 'success'>('upload');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fileName, setFileName] = useState<string>('');
  const [events, setEvents] = useState<PreviewEventItem[]>([]);
  const [gpxBlurred, setGpxBlurred] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successCount, setSuccessCount] = useState<number>(0);
  const [removedCount, setRemovedCount] = useState<number>(0);
  // A new programme replaces what is planned on its dates (prefilled rides, an earlier version).
  const [replaceDates, setReplaceDates] = useState(true);

  // Step 1: Upload and Parse PDF
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;

    const file = e.target.files[0];
    setFileName(file.name);
    const formData = new FormData();
    formData.append('file', file);

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const response = await parsePdfForPreviewAction(formData);
      if (response.success && response.events && response.events.length > 0) {
        const mapped = response.events.map((ev, index) => ({
          ...ev,
          id: ev.id || `temp-${index + 1}`,
          selected: true,
        }));
        const initialBlurred: Record<string, boolean> = {};
        for (const ev of mapped) {
          if (ev.gpxUrl?.trim()) initialBlurred[ev.id] = true;
        }
        setGpxBlurred(initialBlurred);
        setEvents(mapped);
        setStep('preview');
      } else {
        setErrorMessage(response.message || 'Aucun événement détecté dans le PDF.');
      }
    } catch (error) {
      console.error('Error parsing PDF:', error);
      setErrorMessage(
        'Une erreur est survenue lors du traitement du fichier: ' +
          (error instanceof Error ? error.message : String(error))
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // Selection toggle
  const toggleSelectAll = (select: boolean) => {
    setEvents((prev) => prev.map((e) => ({ ...e, selected: select })));
  };

  const toggleSelectEvent = (id: string) => {
    setEvents((prev) =>
      prev.map((e) => (e.id === id ? { ...e, selected: !e.selected } : e))
    );
  };

  // Field change
  const handleFieldChange = (id: string, field: keyof CalendarEvent, value: string) => {
    if (field === 'gpxUrl') {
      setGpxBlurred((prev) => ({ ...prev, [id]: false }));
    }
    setEvents((prev) =>
      prev.map((e) => (e.id === id ? { ...e, [field]: value } : e))
    );
  };

  // Delete line
  const handleDeleteRow = (id: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
  };

  // Add empty row
  const handleAddManualRow = () => {
    const today = new Date().toISOString().split('T')[0];
    const newEvent: PreviewEventItem = {
      id: `manual-${Date.now()}`,
      isoDate: today,
      location: 'Place de Blanmont',
      distances: '70-90',
      departure: '8h30',
      address: 'Place de Blanmont',
      remarks: '',
      alternative: '',
      group: 'Blanmont',
      gpxUrl: '',
      selected: true,
    };
    setEvents((prev) => [newEvent, ...prev]);
  };

  // Step 2: Confirm and Save to Firebase
  const handleConfirmImport = async () => {
    const selectedEvents = events.filter((e) => e.selected);
    if (selectedEvents.length === 0) {
      toast.error('Veuillez sélectionner au moins un événement à importer.');
      return;
    }

    const nextBlurred: Record<string, boolean> = { ...gpxBlurred };
    let firstInvalid: { id: string; message: string } | null = null;
    for (const ev of selectedEvents) {
      if (ev.gpxUrl?.trim()) {
        nextBlurred[ev.id] = true;
        const check = classifyTraceLink(ev.gpxUrl, { context: 'event' });
        if (isBlockingTraceLink(check) && !firstInvalid) {
          firstInvalid = { id: ev.id, message: check!.message };
        }
      }
    }
    if (firstInvalid) {
      setGpxBlurred(nextBlurred);
      setErrorMessage(firstInvalid.message);
      toast.error(firstInvalid.message);
      document.getElementById(`event-gpx-${firstInvalid.id}`)?.focus();
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const cleanEventsToSave: CalendarEvent[] = selectedEvents.map((e) => ({
        id: e.id,
        isoDate: e.isoDate,
        location: e.location,
        distances: e.distances,
        departure: e.departure,
        address: e.address,
        remarks: e.remarks,
        alternative: e.alternative,
        group: e.group || 'Blanmont',
        gpxUrl: e.gpxUrl || '',
      }));

      const res = await saveImportedEventsAction(cleanEventsToSave, { replaceDates });
      if (res.success) {
        setSuccessCount(res.count || selectedEvents.length);
        setRemovedCount(res.removed ?? 0);
        setStep('success');
      } else {
        setErrorMessage(res.message || 'Échec de l’importation.');
      }
    } catch (error) {
      console.error('Error saving events:', error);
      setErrorMessage(
        'Erreur lors de l’enregistrement: ' +
          (error instanceof Error ? error.message : String(error))
      );
    } finally {
      setIsSaving(false);
    }
  };

  const selectedCount = events.filter((e) => e.selected).length;
  const plural = (n: number): string => (n > 1 ? 's' : '');

  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/events"
        backLabel="Retour à la liste des événements"
        title="Importation du calendrier (PDF)"
        description="Lecture du PDF, puis vérification des sorties avant l’enregistrement."
        rightExtra={
          // Where the import stands: the two steps, the current one in ink.
          <ol aria-label="Étapes de l’import" className="flex flex-wrap items-center gap-2">
            <li aria-current={step === 'upload' ? 'step' : undefined}>
              <Badge size="sm" variant={step === 'upload' ? 'neutral' : 'success'}>
                1. Sélection PDF
              </Badge>
            </li>
            <li aria-hidden="true" className="text-ink-3 dark:text-snow-3">
              →
            </li>
            <li aria-current={step === 'preview' ? 'step' : undefined}>
              <Badge size="sm" variant={step === 'preview' ? 'neutral' : step === 'success' ? 'success' : 'paper'}>
                2. Prévisualisation &amp; validation
              </Badge>
            </li>
          </ol>
        }
      />

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-brand/30 bg-brand-tint px-4 py-3 text-xs font-semibold text-brand-strong dark:bg-brand/15 dark:text-brand-soft"
        >
          <ExclamationCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{errorMessage}</p>
        </div>
      )}

      {/* STEP 1: UPLOAD */}
      {step === 'upload' && (
        <AdminSection
          tone="band"
          title="Calendrier PDF officiel"
          description="Dates, lieux, départs et distances sont extraits automatiquement avant validation."
        >
          <label
            htmlFor="events-pdf-upload"
            className="group flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-paper-2 px-6 py-10 text-center transition-colors duration-150 hover:border-brand hover:bg-brand/5 dark:border-night-line dark:bg-night"
          >
            <DocumentArrowUpIcon className="h-6 w-6 text-brand" aria-hidden="true" />
            <span className="font-narrow text-sm font-bold uppercase tracking-wider text-ink transition-colors duration-150 group-hover:text-brand-strong dark:text-snow">
              {isProcessing ? 'Extraction des événements en cours…' : 'Choisir le calendrier PDF'}
            </span>
            <span className="text-xs text-ink-3 dark:text-snow-3">Format .pdf accepté</span>
            <input
              id="events-pdf-upload"
              type="file"
              aria-label="Choisir le calendrier PDF"
              className="hidden"
              accept=".pdf"
              onChange={handleFileUpload}
              disabled={isProcessing}
            />
          </label>

          {isProcessing && (
            <p className="mt-4 flex items-center justify-center gap-2 font-narrow text-xs font-semibold text-ink-2 dark:text-snow-2">
              <ArrowPathIcon className="h-4 w-4 animate-spin text-brand" aria-hidden="true" />
              <span>Analyse du document et extraction des sorties…</span>
            </p>
          )}
        </AdminSection>
      )}

      {/* STEP 2: PREVIEW & EDIT TABLE */}
      {step === 'preview' && (
        <>
          <AdminSection
            tone="band"
            flush
            title="Sorties extraites"
            description={
              <>
                <strong className="tabular-nums text-ink dark:text-snow">{events.length}</strong> sortie{plural(events.length)} ·{' '}
                <strong className="tabular-nums text-ink dark:text-snow">{selectedCount}</strong> sélectionnée{plural(selectedCount)} pour l&apos;import
                {fileName && <> · {fileName}</>}
              </>
            }
            aside={
              <div className="action-row flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => toggleSelectAll(true)} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                  Tout cocher
                </button>
                <button type="button" onClick={() => toggleSelectAll(false)} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                  Tout décocher
                </button>
                <button type="button" onClick={handleAddManualRow} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                  <PlusIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                  <span>Ajouter une ligne</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('upload');
                    setEvents([]);
                  }}
                  className={adminTextLinkClass}
                >
                  Recharger un PDF
                </button>
              </div>
            }
          >
            <div className="table-stack max-h-[600px] overflow-auto">
              <table className={cn(adminTableClass, 'text-left text-xs')}>
                <thead className={cn(adminTheadClass, 'sticky top-0 z-10')}>
                  <tr>
                    <th scope="col" className={cn(previewThClass, 'w-10 text-center')}>
                      <span className="sr-only">Sélectionner</span>
                    </th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[130px]')}>Date (YYYY-MM-DD)</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[180px]')}>Destination / Lieu</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[100px]')}>Distances</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[90px]')}>Départ</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[150px]')}>Lieu RDV / Adresse</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[160px]')}>Remarques</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[160px]')}>Alternative</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[160px]')}>Trace GPX (Lien)</th>
                    <th scope="col" className={cn(previewThClass, 'w-12 text-center')}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className={adminTbodyClass}>
                  {events.map((event) => (
                    <tr key={event.id} className={cn(adminRowClass, !event.selected && 'bg-paper-2/40 opacity-50 dark:bg-night-3/40')}>
                      {/* Checkbox */}
                      <td data-label="Sélectionner" className={cn(previewTdClass, 'text-center')}>
                        <input
                          id={`event-select-${event.id}`}
                          type="checkbox"
                          aria-label={`Sélectionner l'événement du ${event.isoDate || event.location || 'nouveau'}`}
                          checked={event.selected}
                          onChange={() => toggleSelectEvent(event.id)}
                          className={adminCheckboxClass}
                        />
                      </td>

                      {/* Date */}
                      <td data-label="Date (YYYY-MM-DD)" className={previewTdClass}>
                        <input
                          id={`event-date-${event.id}`}
                          type="date"
                          aria-label={`Date pour ${event.location || 'l\'événement'}`}
                          value={event.isoDate}
                          onChange={(e) => handleFieldChange(event.id, 'isoDate', e.target.value)}
                          className={cn(cellInputClass, 'tabular-nums')}
                        />
                      </td>

                      {/* Location */}
                      <td data-label="Destination / Lieu" className={previewTdClass}>
                        <input
                          id={`event-location-${event.id}`}
                          type="text"
                          aria-label={`Lieu pour l'événement du ${event.isoDate || 'sélectionné'}`}
                          value={event.location}
                          onChange={(e) => handleFieldChange(event.id, 'location', e.target.value)}
                          className={cn(cellInputClass, 'font-semibold')}
                        />
                      </td>

                      {/* Distances */}
                      <td data-label="Distances" className={previewTdClass}>
                        <input
                          id={`event-distances-${event.id}`}
                          type="text"
                          aria-label={`Distances pour ${event.location || 'l\'événement'}`}
                          value={event.distances || ''}
                          placeholder="70-90"
                          onChange={(e) => handleFieldChange(event.id, 'distances', e.target.value)}
                          className={cn(cellInputClass, 'tabular-nums')}
                        />
                      </td>

                      {/* Departure */}
                      <td data-label="Départ" className={previewTdClass}>
                        <input
                          id={`event-departure-${event.id}`}
                          type="text"
                          aria-label={`Heure de départ pour ${event.location || 'l\'événement'}`}
                          value={event.departure || ''}
                          placeholder="8h30"
                          onChange={(e) => handleFieldChange(event.id, 'departure', e.target.value)}
                          className={cn(cellInputClass, 'tabular-nums')}
                        />
                      </td>

                      {/* Address / RDV */}
                      <td data-label="Lieu RDV / Adresse" className={previewTdClass}>
                        <input
                          id={`event-address-${event.id}`}
                          type="text"
                          aria-label={`Adresse de départ pour ${event.location || 'l\'événement'}`}
                          value={event.address || ''}
                          placeholder="Place de Blanmont"
                          onChange={(e) => handleFieldChange(event.id, 'address', e.target.value)}
                          className={cellInputClass}
                        />
                      </td>

                      {/* Remarks */}
                      <td data-label="Remarques" className={previewTdClass}>
                        <input
                          id={`event-remarks-${event.id}`}
                          type="text"
                          aria-label={`Remarques pour ${event.location || 'l\'événement'}`}
                          value={event.remarks || ''}
                          placeholder="Optionnel"
                          onChange={(e) => handleFieldChange(event.id, 'remarks', e.target.value)}
                          className={cellInputClass}
                        />
                      </td>

                      {/* Alternative (shown as « Raccourci » on the calendar) */}
                      <td data-label="Alternative" className={previewTdClass}>
                        <input
                          id={`event-alternative-${event.id}`}
                          type="text"
                          aria-label={`Alternative pour ${event.location || 'l\'événement'}`}
                          value={event.alternative || ''}
                          placeholder="Optionnel"
                          onChange={(e) => handleFieldChange(event.id, 'alternative', e.target.value)}
                          className={cellInputClass}
                        />
                      </td>

                      {/* GPX Url */}
                      <td data-label="Trace GPX (Lien)" className={previewTdClass}>
                        {(() => {
                          const gpxCheck =
                            gpxBlurred[event.id] && event.gpxUrl?.trim()
                              ? classifyTraceLink(event.gpxUrl, { context: 'event' })
                              : null;
                          const isGpxError = isBlockingTraceLink(gpxCheck);
                          const isGpxWarning = gpxCheck?.severity === 'warning' && gpxCheck.code !== 'short-link';
                          const feedbackId = `event-gpx-${event.id}-feedback`;
                          return (
                            <>
                              <input
                                id={`event-gpx-${event.id}`}
                                type="url"
                                inputMode="url"
                                autoCorrect="off"
                                autoCapitalize="none"
                                spellCheck={false}
                                aria-label={`Lien GPX pour ${event.location || 'l\'événement'}`}
                                aria-invalid={isGpxError ? 'true' : 'false'}
                                aria-describedby={isGpxError || isGpxWarning ? feedbackId : undefined}
                                value={event.gpxUrl || ''}
                                placeholder="Lien Garmin / Komoot / GPX"
                                onChange={(e) => handleFieldChange(event.id, 'gpxUrl', e.target.value)}
                                onBlur={() => setGpxBlurred((prev) => ({ ...prev, [event.id]: true }))}
                                className={cn(
                                  cellInputClass,
                                  isGpxError && 'border-brand focus:border-brand focus:ring-brand'
                                )}
                              />
                              {isGpxError && (
                                <p
                                  id={feedbackId}
                                  role="alert"
                                  className="mt-1 text-xs font-medium leading-snug text-brand-strong dark:text-brand-soft"
                                >
                                  {gpxCheck!.message}
                                </p>
                              )}
                              {isGpxWarning && (
                                <p
                                  id={feedbackId}
                                  className="mt-1 text-xs leading-snug text-ink-2 dark:text-snow-2"
                                >
                                  {gpxCheck!.message}
                                </p>
                              )}
                            </>
                          );
                        })()}
                      </td>

                      {/* Delete */}
                      <td data-label="Actions" className={cn(previewTdClass, 'text-center')}>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(event.id)}
                          className={cn(adminRowActionClass, 'hover:text-brand-strong dark:hover:text-brand-soft')}
                          title="Supprimer cette ligne"
                          aria-label={`Retirer la ligne du ${event.isoDate || event.location || 'nouvel événement'}`}
                        >
                          <TrashIcon className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSection>

          {/* Confirmation bar: stays in view while the table scrolls. */}
          <div className={cn(adminBandClass, 'sticky bottom-4 z-20 flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between')}>
            <div className="space-y-1.5">
              <p className="text-xs text-ink-2 dark:text-snow-2">
                <strong className="font-semiwide tabular-nums text-ink dark:text-snow">{selectedCount}</strong> sortie{plural(selectedCount)} prête{plural(selectedCount)} à être ajoutée{plural(selectedCount)} au calendrier.
              </p>
              <label htmlFor="import-replace-dates" className="flex items-center gap-2 text-xs text-ink-2 dark:text-snow-2">
                <input
                  id="import-replace-dates"
                  type="checkbox"
                  checked={replaceDates}
                  onChange={(e) => setReplaceDates(e.target.checked)}
                  className={adminCheckboxClass}
                />
                <span>Remplacer les sorties à venir déjà prévues à ces dates</span>
              </label>
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
              <button type="button" onClick={() => setStep('upload')} className={buttonVariants({ variant: 'admin-secondary' })}>
                Annuler
              </button>
              <Button
                type="button"
                variant="admin-primary"
                onClick={handleConfirmImport}
                isLoading={isSaving}
                disabled={isSaving || selectedCount === 0}
              >
                {isSaving ? 'Enregistrement dans le calendrier…' : `Valider et importer ${selectedCount} événements`}
              </Button>
            </div>
          </div>
        </>
      )}

      {/* STEP 3: SUCCESS */}
      {step === 'success' && (
        <AdminSection tone="band" title="Importation réussie" aside={<Badge variant="success" size="sm">Enregistré</Badge>}>
          <p role="status" className="text-sm text-ink-2 dark:text-snow-2">
            <strong className="font-semiwide tabular-nums text-ink dark:text-snow">{successCount} événements</strong> ont été
            enregistrés et sont désormais visibles sur le calendrier public.
            {removedCount > 0 && (
              <>
                {' '}
                <strong className="font-semiwide tabular-nums text-ink dark:text-snow">{removedCount}</strong> ancienne{plural(removedCount)} sortie{plural(removedCount)} prévue{plural(removedCount)} à ces dates {removedCount > 1 ? 'ont' : 'a'} été supprimée{plural(removedCount)}.
              </>
            )}
          </p>
          <div className="action-row mt-5 flex flex-wrap gap-3">
            <Link href="/admin/events" className={buttonVariants({ variant: 'admin-primary' })}>
              Voir les événements dans l&apos;admin
            </Link>
            <Link href="/calendrier" className={buttonVariants({ variant: 'admin-secondary' })}>
              Consulter le calendrier public
            </Link>
          </div>
        </AdminSection>
      )}
    </div>
  );
}
