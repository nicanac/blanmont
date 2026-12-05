'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowPathIcon, ExclamationCircleIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import Badge from '@/app/components/ui/Badge';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { getTodayIso } from '@/app/utils/date';
import { formatDateWeekday } from '@/app/utils/format';
import { defaultPrefillPeriods, type RideTemplate } from '@/app/lib/season-prefill';
import AdminPageHeader from '../../components/AdminPageHeader';
import AdminSection from '../../components/AdminSection';
import { adminCheckboxClass, adminInputClass, adminLabelClass } from '../../components/admin-field-classes';
import {
  adminBandClass,
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminThClass,
  adminTheadClass,
  adminTextLinkClass,
} from '../../components/admin-ui';
import {
  previewPrefillAction,
  savePrefillAction,
  type PrefillPeriodsInput,
  type PrefillRide,
} from './actions';

/** Compact cells: the preview edits five fields a row. */
const previewThClass = cn(adminThClass, 'px-3');
const previewTdClass = 'px-3 py-2';
const cellInputClass =
  'w-full rounded-sm border border-line bg-white px-2.5 py-1.5 text-xs text-ink transition-colors duration-150 focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night dark:text-snow';

interface PreviewRide extends PrefillRide {
  selected: boolean;
}

type Step = 'periods' | 'preview' | 'success';

const plural = (n: number): string => (n > 1 ? 's' : '');

/** « Départ 13h00 · Club Blanmont · 60-90 km » */
function templateLine(t: RideTemplate): string {
  return [t.departure && `Départ ${t.departure}`, t.location, t.distances && `${t.distances} km`]
    .filter(Boolean)
    .join(' · ');
}

/**
 * /admin/events/prefill: fills the calendar with a Saturday and a Sunday ride per weekend while the
 * official calendar is not out. The rides copy the most common values of a reference period (for
 * the winter: October and November), shown in a preview that is edited before it is saved.
 */
export default function PrefillEventsPage(): React.ReactElement {
  const [periods, setPeriods] = useState<PrefillPeriodsInput>(() => defaultPrefillPeriods(getTodayIso()));
  const [step, setStep] = useState<Step>('periods');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rides, setRides] = useState<PreviewRide[]>([]);
  const [models, setModels] = useState<{ saturday: RideTemplate; sunday: RideTemplate; count: number } | null>(null);
  const [result, setResult] = useState<{ created: number; skipped: string[] } | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const showError = (message: string): void => {
    setError(message);
    // Move focus to the message so a screen reader reads it and a keyboard user lands on it.
    requestAnimationFrame(() => errorRef.current?.focus());
  };

  const setPeriod = (field: keyof PrefillPeriodsInput) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setPeriods((prev) => ({ ...prev, [field]: e.target.value }));

  // Step 1: read the calendar and build the proposal (nothing is written).
  const handlePreview = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const res = await previewPrefillAction(periods);
      if (res.success && res.rides && res.saturday && res.sunday) {
        setRides(res.rides.map((ride) => ({ ...ride, selected: true })));
        setModels({ saturday: res.saturday, sunday: res.sunday, count: res.referenceCount ?? 0 });
        setStep('preview');
      } else {
        showError(res.message);
      }
    } catch (err) {
      showError('Erreur : ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsLoading(false);
    }
  };

  const toggleAll = (selected: boolean): void => setRides((prev) => prev.map((r) => ({ ...r, selected })));
  const toggleRide = (isoDate: string): void =>
    setRides((prev) => prev.map((r) => (r.isoDate === isoDate ? { ...r, selected: !r.selected } : r)));
  const editRide = (isoDate: string, field: keyof RideTemplate, value: string): void =>
    setRides((prev) => prev.map((r) => (r.isoDate === isoDate ? { ...r, [field]: value } : r)));

  // Step 2: save the checked rides.
  const handleSave = async (): Promise<void> => {
    const selected = rides.filter((r) => r.selected);
    if (selected.length === 0) {
      toast.error('Cochez au moins une sortie à ajouter.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const res = await savePrefillAction(
        selected.map(({ isoDate, departure, location, address, distances, group, remarks, alternative }) => ({
          isoDate,
          departure,
          location,
          address,
          distances,
          group,
          remarks,
          alternative,
        }))
      );
      if (res.success) {
        setResult({ created: res.created ?? selected.length, skipped: res.skipped ?? [] });
        setStep('success');
      } else {
        showError(res.message);
      }
    } catch (err) {
      showError('Erreur : ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSaving(false);
    }
  };

  const selectedCount = rides.filter((r) => r.selected).length;

  return (
    <div className="space-y-6 pb-16">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/events"
        backLabel="Retour à la liste des événements"
        title="Préremplir le calendrier"
        description="Un samedi et un dimanche par week-end, sur le modèle d’une période de référence, en attendant le calendrier officiel."
        rightExtra={
          <ol aria-label="Étapes du préremplissage" className="flex flex-wrap items-center gap-2">
            <li aria-current={step === 'periods' ? 'step' : undefined}>
              <Badge size="sm" variant={step === 'periods' ? 'neutral' : 'success'}>
                1. Périodes
              </Badge>
            </li>
            <li aria-hidden="true" className="text-ink-3 dark:text-snow-3">
              →
            </li>
            <li aria-current={step === 'preview' ? 'step' : undefined}>
              <Badge size="sm" variant={step === 'preview' ? 'neutral' : step === 'success' ? 'success' : 'paper'}>
                2. Vérification &amp; ajout
              </Badge>
            </li>
          </ol>
        }
      />

      {error && (
        <div
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-brand/30 bg-brand-tint px-4 py-3 text-xs font-semibold text-brand-strong focus-visible:outline-2 focus-visible:outline-brand dark:bg-brand/15 dark:text-brand-soft"
        >
          <ExclamationCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      {/* STEP 1: PERIODS */}
      {step === 'periods' && (
        <AdminSection
          tone="band"
          title="Périodes"
          description="Les sorties de la période de référence servent de modèle. Les dates qui ont déjà une sortie ne sont jamais touchées."
        >
          <form aria-label="Périodes du préremplissage" onSubmit={handlePreview} className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              <fieldset className="space-y-4">
                <legend className={adminLabelClass}>Période à préremplir</legend>
                <div>
                  <label htmlFor="prefill-from" className={adminLabelClass}>
                    Du
                  </label>
                  <input
                    id="prefill-from"
                    name="from"
                    type="date"
                    required
                    value={periods.from}
                    onChange={setPeriod('from')}
                    className={cn(adminInputClass, 'tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="prefill-to" className={adminLabelClass}>
                    Au
                  </label>
                  <input
                    id="prefill-to"
                    name="to"
                    type="date"
                    required
                    min={periods.from}
                    value={periods.to}
                    onChange={setPeriod('to')}
                    className={cn(adminInputClass, 'tabular-nums')}
                  />
                </div>
              </fieldset>

              <fieldset className="space-y-4">
                <legend className={adminLabelClass}>Période de référence</legend>
                <div>
                  <label htmlFor="prefill-ref-from" className={adminLabelClass}>
                    Du
                  </label>
                  <input
                    id="prefill-ref-from"
                    name="refFrom"
                    type="date"
                    required
                    value={periods.refFrom}
                    onChange={setPeriod('refFrom')}
                    aria-describedby="prefill-ref-help"
                    className={cn(adminInputClass, 'tabular-nums')}
                  />
                </div>
                <div>
                  <label htmlFor="prefill-ref-to" className={adminLabelClass}>
                    Au
                  </label>
                  <input
                    id="prefill-ref-to"
                    name="refTo"
                    type="date"
                    required
                    min={periods.refFrom}
                    value={periods.refTo}
                    onChange={setPeriod('refTo')}
                    aria-describedby="prefill-ref-help"
                    className={cn(adminInputClass, 'tabular-nums')}
                  />
                </div>
                <p id="prefill-ref-help" className="text-xs text-ink-3 dark:text-snow-3">
                  Par défaut : les deux mois pleins avant le mois en cours. Elle doit contenir au moins un samedi et un dimanche.
                </p>
              </fieldset>
            </div>

            <Button type="submit" variant="admin-primary" isLoading={isLoading} disabled={isLoading}>
              {isLoading ? 'Lecture du calendrier…' : 'Prévisualiser les sorties'}
            </Button>
          </form>

          {isLoading && (
            <p role="status" className="mt-4 flex items-center gap-2 font-narrow text-xs font-semibold text-ink-2 dark:text-snow-2">
              <ArrowPathIcon className="h-4 w-4 animate-spin text-brand" aria-hidden="true" />
              <span>Lecture des sorties de référence…</span>
            </p>
          )}
        </AdminSection>
      )}

      {/* STEP 2: PREVIEW & EDIT */}
      {step === 'preview' && models && (
        <>
          <AdminSection
            tone="band"
            title="Modèle repris"
            description={`D’après ${models.count} sortie${plural(models.count)} du ${formatDateWeekday(periods.refFrom)} au ${formatDateWeekday(periods.refTo)} : chaque champ prend la valeur la plus fréquente du jour.`}
          >
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className={adminLabelClass}>Samedi</dt>
                <dd className="text-ink dark:text-snow">{templateLine(models.saturday)}</dd>
              </div>
              <div>
                <dt className={adminLabelClass}>Dimanche</dt>
                <dd className="text-ink dark:text-snow">{templateLine(models.sunday)}</dd>
              </div>
            </dl>
          </AdminSection>

          <AdminSection
            tone="band"
            flush
            title="Sorties proposées"
            description={
              <>
                <strong className="tabular-nums text-ink dark:text-snow">{rides.length}</strong> sortie{plural(rides.length)} ·{' '}
                <strong className="tabular-nums text-ink dark:text-snow">{selectedCount}</strong> cochée{plural(selectedCount)}
              </>
            }
            aside={
              <div className="action-row flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => toggleAll(true)} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                  Tout cocher
                </button>
                <button type="button" onClick={() => toggleAll(false)} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                  Tout décocher
                </button>
                <button type="button" onClick={() => setStep('periods')} className={adminTextLinkClass}>
                  Changer les périodes
                </button>
              </div>
            }
          >
            <div className="table-stack max-h-[600px] overflow-auto">
              <table className={cn(adminTableClass, 'text-left text-xs')}>
                <thead className={cn(adminTheadClass, 'sticky top-0 z-10')}>
                  <tr>
                    <th scope="col" className={cn(previewThClass, 'w-10 text-center')}>
                      <span className="sr-only">Ajouter</span>
                    </th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[150px]')}>Date</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[90px]')}>Départ</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[160px]')}>Lieu</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[100px]')}>Distances</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[150px]')}>Lieu RDV / Adresse</th>
                    <th scope="col" className={cn(previewThClass, 'min-w-[160px]')}>Remarques</th>
                  </tr>
                </thead>
                <tbody className={adminTbodyClass}>
                  {rides.map((ride) => {
                    const day = formatDateWeekday(ride.isoDate);
                    return (
                      <tr key={ride.isoDate} className={cn(adminRowClass, !ride.selected && 'bg-paper-2/40 opacity-50 dark:bg-night-3/40')}>
                        <td data-label="Ajouter" className={cn(previewTdClass, 'text-center')}>
                          <input
                            id={`prefill-select-${ride.isoDate}`}
                            type="checkbox"
                            aria-label={`Ajouter la sortie du ${day}`}
                            checked={ride.selected}
                            onChange={() => toggleRide(ride.isoDate)}
                            className={adminCheckboxClass}
                          />
                        </td>
                        <td data-label="Date" className={cn(previewTdClass, 'font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2')}>
                          {day}
                        </td>
                        {(
                          [
                            ['departure', 'Départ', '13h00'],
                            ['location', 'Lieu', 'Club Blanmont'],
                            ['distances', 'Distances', '60-90'],
                            ['address', 'Lieu RDV / Adresse', 'Place de Féchère'],
                            ['remarks', 'Remarques', 'Optionnel'],
                          ] as const
                        ).map(([field, label, placeholder]) => (
                          <td key={field} data-label={label} className={previewTdClass}>
                            <input
                              id={`prefill-${field}-${ride.isoDate}`}
                              type="text"
                              aria-label={`${label} de la sortie du ${day}`}
                              value={ride[field]}
                              placeholder={placeholder}
                              onChange={(e) => editRide(ride.isoDate, field, e.target.value)}
                              className={cn(cellInputClass, (field === 'departure' || field === 'distances') && 'tabular-nums')}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AdminSection>

          {/* Confirmation bar: stays in view while the table scrolls. */}
          <div className={cn(adminBandClass, 'sticky bottom-4 z-20 flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between')}>
            <p className="text-xs text-ink-2 dark:text-snow-2">
              <strong className="font-semiwide tabular-nums text-ink dark:text-snow">{selectedCount}</strong> sortie{plural(selectedCount)} à ajouter au calendrier.
              Les traces GPX se lient ensuite, sortie par sortie.
            </p>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
              <button type="button" onClick={() => setStep('periods')} className={buttonVariants({ variant: 'admin-secondary' })}>
                Annuler
              </button>
              <Button
                type="button"
                variant="admin-primary"
                onClick={handleSave}
                isLoading={isSaving}
                disabled={isSaving || selectedCount === 0}
              >
                {isSaving ? 'Enregistrement…' : `Ajouter ${selectedCount} sortie${plural(selectedCount)}`}
              </Button>
            </div>
          </div>
        </>
      )}

      {/* STEP 3: SUCCESS */}
      {step === 'success' && result && (
        <AdminSection tone="band" title="Calendrier prérempli" aside={<Badge variant="success" size="sm">Enregistré</Badge>}>
          <p role="status" className="text-sm text-ink-2 dark:text-snow-2">
            <strong className="font-semiwide tabular-nums text-ink dark:text-snow">
              {result.created} sortie{plural(result.created)}
            </strong>{' '}
            ajoutée{plural(result.created)} au calendrier public.
            {result.skipped.length > 0 && (
              <>
                {' '}
                {result.skipped.length} date{plural(result.skipped.length)} déjà occupée{plural(result.skipped.length)}{' '}
                {result.skipped.length > 1 ? 'laissées intactes' : 'laissée intacte'}.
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
