'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  ArrowTopRightOnSquareIcon,
  ClipboardDocumentIcon,
  DocumentDuplicateIcon,
  PencilSquareIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Button } from '@/app/components/ui/Button';
import { Select } from '@/app/components/ui/Select';
import { holidayName } from '@/app/lib/belgian-holidays';
import { cn } from '@/app/utils/cn';
import type { CalendarEvent } from '@/app/types';
import { adminInputClass, adminLabelClass } from '../../components/admin-field-classes';
import { TONE_MARK_CLASS } from './PlannerDayCell';
import {
  PLANNER_GROUPS,
  groupInitial,
  groupTone,
  longDayLabel,
  rideToQuick,
  ridesCount,
  shortDayLabel,
  suggestRide,
  type PlannerClip,
  type QuickRide,
} from './year-planner';

/** Result of a copy or paste made from the sheet, printed in it (a toast would sit under the modal). */
export interface SheetNote {
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface DaySheetProps {
  /** Day shown, `null` when the sheet is closed. */
  iso: string | null;
  /** Every ride of the year, for the day's list and the defaults of a new ride. */
  events: ReadonlyArray<CalendarEvent>;
  onClose: () => void;
  onSaved: (event: CalendarEvent) => void;
  onDeleted: (id: string) => void;
  /** Rides in the planner clipboard, if any. */
  clip: PlannerClip | null;
  /** How many of the clipboard's rides a paste here would create (0: this day holds them already). */
  pasteCount: number;
  /** Outcome of the last copy or paste from this sheet. */
  note: SheetNote | null;
  /** Copy this day's rides into the clipboard. */
  onCopy: () => void;
  /** Paste the clipboard's rides on this day. */
  onPaste: () => void;
  /** Rides are being pasted: the paste button waits. */
  pasting: boolean;
}

/** Fields the quick form writes; traces and the meeting address stay on the full ride form. */
function quickBody(ride: QuickRide): QuickRide {
  return {
    isoDate: ride.isoDate,
    departure: ride.departure.trim(),
    location: ride.location.trim(),
    distances: ride.distances.trim(),
    group: ride.group,
    remarks: ride.remarks.trim(),
    alternative: ride.alternative.trim(),
  };
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  if (![400, 404, 422].includes(response.status)) return fallback;
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error || fallback;
}

/**
 * The day sheet of the year planner: a modal on one day with its rides (edit, full form, delete)
 * and a quick form to add one. A new ride takes the departure, distances and group of the last
 * ride on the same weekday, so planning a season is mostly typing the place.
 */
export default function DaySheet({
  iso,
  events,
  onClose,
  onSaved,
  onDeleted,
  clip,
  pasteCount,
  note,
  onCopy,
  onPaste,
  pasting,
}: DaySheetProps): React.ReactElement {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const locationRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const fieldId = useId();
  const [syncedIso, setSyncedIso] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<QuickRide | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const dayEvents = iso ? events.filter((e) => e.isoDate === iso) : [];

  // New day: reset the form to a suggested ride (state adjusted while rendering, no effect).
  if (iso !== syncedIso) {
    setSyncedIso(iso);
    setEditingId(null);
    setConfirmDeleteId(null);
    setBusy(false);
    setForm(iso ? suggestRide(iso, events) : null);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (iso && !dialog.open) {
      dialog.showModal();
      // React's autoFocus ran while the dialog was still closed: put the caret in the place field.
      locationRef.current?.focus();
    } else if (!iso && dialog.open) dialog.close();
  }, [iso]);

  // Esc, the back gesture, a click outside and the close button all end in the dialog's `close`.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = (): void => onClose();
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  // Light dismiss where `closedby="any"` is not supported yet (Safari): press and release outside.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    const outside = (e: PointerEvent): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const down = (e: PointerEvent): void => {
      pressedOutside = outside(e);
    };
    const up = (e: PointerEvent): void => {
      if (pressedOutside && outside(e) && dialog.open) dialog.close();
    };
    dialog.addEventListener('pointerdown', down);
    dialog.addEventListener('pointerup', up);
    return () => {
      dialog.removeEventListener('pointerdown', down);
      dialog.removeEventListener('pointerup', up);
    };
  }, []);

  const set =
    (key: keyof QuickRide) =>
    (e: { target: { value: string } }): void =>
      setForm((prev) => (prev ? { ...prev, [key]: e.target.value } : prev));

  const startEdit = (event: CalendarEvent): void => {
    setEditingId(event.id);
    setConfirmDeleteId(null);
    setForm(rideToQuick(event));
  };

  const startNew = (): void => {
    if (!iso) return;
    setEditingId(null);
    setForm(suggestRide(iso, events));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (!form || !iso || busy) return;
    const body = quickBody(form);
    setBusy(true);
    try {
      if (editingId) {
        const current = events.find((ev) => ev.id === editingId);
        const response = await fetch(`/api/admin/events/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!response.ok) {
          toast.error(await errorMessage(response, "Impossible d'enregistrer la sortie"));
          return;
        }
        if (current) onSaved({ ...current, ...body });
        toast.success(`Sortie modifiée · ${longDayLabel(body.isoDate)}`);
      } else {
        const response = await fetch('/api/admin/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // The sheet lists the day's rides above the form: a second one is a choice.
          body: JSON.stringify({ ...body, allowSameDay: true }),
        });
        const result = (await response.json().catch(() => null)) as { id?: string; error?: string } | null;
        if (!response.ok || !result?.id) {
          toast.error(result?.error || "Impossible d'ajouter la sortie");
          return;
        }
        onSaved({ id: result.id, address: '', gpxUrl: '', ...body });
        toast.success(`Sortie ajoutée · ${longDayLabel(body.isoDate)}`);
      }
      // Back to the grid, on the day just planned: the dialog returns focus to its cell.
      dialogRef.current?.close();
    } catch {
      toast.error('Connexion perdue : la sortie n’est pas enregistrée');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (event: CalendarEvent): Promise<void> => {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/events/${event.id}`, { method: 'DELETE' });
      if (!response.ok) {
        toast.error(await errorMessage(response, 'Impossible de supprimer la sortie'));
        return;
      }
      onDeleted(event.id);
      setConfirmDeleteId(null);
      if (editingId === event.id) startNew();
      toast.success(`Sortie supprimée · ${event.location || longDayLabel(event.isoDate)}`);
    } catch {
      toast.error('Connexion perdue : la sortie n’est pas supprimée');
    } finally {
      setBusy(false);
    }
  };

  const editing = editingId ? dayEvents.find((e) => e.id === editingId) : undefined;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto max-h-[90dvh] w-[min(100%-2rem,36rem)] overflow-y-auto overscroll-contain rounded-md border border-ink bg-white p-0 text-ink backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-night/60 dark:border-night-line-strong dark:bg-night-2 dark:text-snow"
    >
      {iso && form ? (
        <div className="flex flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line bg-paper px-5 py-4 dark:border-night-line dark:bg-night">
            <div className="min-w-0">
              <p className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                {dayEvents.length === 0
                  ? 'Jour libre'
                  : `${dayEvents.length} sortie${dayEvents.length > 1 ? 's' : ''} ce jour`}
              </p>
              <h1
                id={titleId}
                className="font-semiwide text-xl font-extrabold uppercase leading-tight text-ink first-letter:uppercase dark:text-snow"
              >
                {longDayLabel(iso)}
              </h1>
              {holidayName(iso) ? (
                <p className="mt-1.5 inline-block rounded-xs border border-ambre-ink/40 bg-ambre/15 px-1.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-wide text-ambre-ink dark:border-ambre/50 dark:text-ambre">
                  Jour férié · {holidayName(iso)}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Fermer le jour"
              className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line bg-white text-ink-3 transition-colors hover:border-ink hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-3 dark:hover:border-snow-2 dark:hover:text-snow"
            >
              <XMarkIcon className="size-5" aria-hidden="true" />
            </button>
          </header>

          {/* The visible twin of the grid's right-click menu: touch screens and screen readers reach it too. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-line px-5 py-3 dark:border-night-line">
            <Button
              type="button"
              variant="admin-secondary"
              size="sm"
              leftIcon={DocumentDuplicateIcon}
              disabled={dayEvents.length === 0}
              title={dayEvents.length === 0 ? 'Ce jour n’a aucune sortie à copier' : undefined}
              onClick={onCopy}
            >
              Copier ce jour
            </Button>
            <Button
              type="button"
              variant="admin-secondary"
              size="sm"
              leftIcon={ClipboardDocumentIcon}
              disabled={!clip || pasteCount === 0}
              title={clip && pasteCount === 0 ? 'Ce jour a déjà ces sorties : rien à coller' : undefined}
              isLoading={pasting}
              onClick={onPaste}
            >
              Coller ici
            </Button>
            <p className="min-w-0 flex-1 basis-40 text-xs text-ink-3 dark:text-snow-3">
              {clip
                ? `Copié : ${shortDayLabel(clip.from)} · ${ridesCount(clip.rides.length)}`
                : 'Copiez un jour pour coller ses sorties (heure, lieu, distances) sur un autre.'}
            </p>
            {note ? (
              <p
                role={note.kind === 'error' ? 'alert' : 'status'}
                className={cn(
                  'basis-full text-sm font-semibold',
                  note.kind === 'error'
                    ? 'text-brand-strong dark:text-brand-soft'
                    : note.kind === 'success'
                      ? 'text-vert dark:text-bois'
                      : 'text-ink-2 dark:text-snow-2',
                )}
              >
                {note.text}
              </p>
            ) : null}
          </div>

          {dayEvents.length > 0 ? (
            <ul className="divide-y divide-line border-b border-line dark:divide-night-line dark:border-night-line">
              {dayEvents.map((event) => {
                const confirming = confirmDeleteId === event.id;
                return (
                  <li
                    key={event.id}
                    className={cn(
                      'flex flex-wrap items-center gap-3 px-5 py-3',
                      editingId === event.id && 'bg-brand-tint/60 dark:bg-night-3',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-xs font-narrow text-xs font-bold',
                        TONE_MARK_CLASS[groupTone(event.group)],
                      )}
                    >
                      {groupInitial(event.group)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-ink dark:text-snow">
                        {event.location || 'Lieu à préciser'}
                      </p>
                      <p className="font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3">
                        {[event.departure, event.group || 'Blanmont', event.distances].filter(Boolean).join(' · ')}
                      </p>
                      {event.alternative ? (
                        <p className="truncate text-xs text-ink-2 dark:text-snow-2">
                          <span className="font-semibold">Alternative :</span> {event.alternative}
                        </p>
                      ) : null}
                    </div>
                    {confirming ? (
                      <div className="flex items-center gap-2" role="group" aria-label="Confirmer la suppression">
                        <span className="text-xs font-semibold text-brand-strong dark:text-brand-soft">Supprimer ?</span>
                        <Button
                          type="button"
                          variant="admin-danger"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleDelete(event)}
                        >
                          Oui
                        </Button>
                        <Button
                          type="button"
                          variant="admin-secondary"
                          size="sm"
                          autoFocus
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Non
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Modifier ${event.location || 'la sortie'}`}
                          onClick={() => startEdit(event)}
                        >
                          <PencilSquareIcon className="size-5" aria-hidden="true" />
                        </Button>
                        <Link
                          href={`/admin/events/${event.id}/edit`}
                          aria-label={`Fiche complète de ${event.location || 'la sortie'} (traces, adresse)`}
                          title="Fiche complète : traces GPX, adresse, alternative"
                          className="inline-flex size-11 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
                        >
                          <ArrowTopRightOnSquareIcon className="size-5" aria-hidden="true" />
                        </Link>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Supprimer ${event.location || 'la sortie'}`}
                          onClick={() => setConfirmDeleteId(event.id)}
                        >
                          <TrashIcon className="size-5" aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 px-5 py-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-semiwide text-sm font-extrabold uppercase tracking-wide text-ink dark:text-snow">
                {editing ? `Modifier · ${editing.location || 'la sortie'}` : 'Ajouter une sortie'}
              </h2>
              {editing ? (
                <button
                  type="button"
                  onClick={startNew}
                  className="cursor-pointer text-xs font-semibold text-brand-strong hover:underline dark:text-brand-soft"
                >
                  Ajouter une autre sortie
                </button>
              ) : null}
            </div>

            <div>
              <label htmlFor={`${fieldId}-location`} className={adminLabelClass}>
                Lieu de départ
              </label>
              <input
                id={`${fieldId}-location`}
                // Remount per ride, so the place field takes the focus on open and on « Modifier ».
                key={editingId ?? 'new'}
                ref={locationRef}
                autoFocus
                required
                maxLength={120}
                value={form.location}
                onChange={set('location')}
                placeholder="Blanmont, Ottignies, Gembloux…"
                className={adminInputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor={`${fieldId}-departure`} className={adminLabelClass}>
                  Départ
                </label>
                <input
                  id={`${fieldId}-departure`}
                  maxLength={40}
                  value={form.departure}
                  onChange={set('departure')}
                  placeholder="09:00"
                  className={cn(adminInputClass, 'tabular-nums')}
                />
              </div>
              <div>
                <label htmlFor={`${fieldId}-group`} className={adminLabelClass}>
                  Groupe
                </label>
                <Select
                  id={`${fieldId}-group`}
                  value={form.group}
                  onValueChange={(value) => setForm((prev) => (prev ? { ...prev, group: value } : prev))}
                  className={adminInputClass}
                  options={[...new Set([...PLANNER_GROUPS, form.group])].map((g) => ({ value: g, label: g }))}
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor={`${fieldId}-distances`} className={adminLabelClass}>
                  Distances
                </label>
                <input
                  id={`${fieldId}-distances`}
                  maxLength={60}
                  value={form.distances}
                  onChange={set('distances')}
                  placeholder="70/90/110 km"
                  className={cn(adminInputClass, 'tabular-nums')}
                />
              </div>
            </div>

            <div>
              <label htmlFor={`${fieldId}-alternative`} className={adminLabelClass}>
                Alternative
              </label>
              <input
                id={`${fieldId}-alternative`}
                maxLength={300}
                value={form.alternative}
                onChange={set('alternative')}
                placeholder="Sortie VTT/Gravel si pluie"
                className={adminInputClass}
              />
            </div>

            <div>
              <label htmlFor={`${fieldId}-remarks`} className={adminLabelClass}>
                Remarques
              </label>
              <input
                id={`${fieldId}-remarks`}
                maxLength={500}
                value={form.remarks}
                onChange={set('remarks')}
                placeholder="Brevet, sortie club, ravito…"
                className={adminInputClass}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Traces GPX et adresse : fiche complète, après l’ajout.
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="admin-secondary" onClick={() => dialogRef.current?.close()}>
                  Fermer
                </Button>
                <Button type="submit" variant="admin-primary" isLoading={busy} disabled={busy}>
                  {editing ? 'Enregistrer' : 'Ajouter'}
                </Button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </dialog>
  );
}
