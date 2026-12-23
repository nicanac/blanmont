'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowPathIcon, LinkIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Spinner } from '@/app/components/ui/Spinner';
import Badge from '@/app/components/ui/Badge';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { adminInputClass, adminLabelClass } from '@/app/admin/components/admin-field-classes';
import {
  adminBandClass,
  adminBandTitleClass,
  adminEyebrowClass,
  adminLedgerClass,
  adminPanelHeadClass,
  adminPanelSubtitleClass,
  adminTextLinkClass,
} from '@/app/admin/components/admin-ui';
import { formatFrenchDate } from '@/app/utils/date';
import { pluralize } from '@/app/utils/format';
import type { CatalogTraceOption, EventTraceRow } from '@/app/lib/event-trace';
import type { BackfillReport } from '@/app/lib/event-trace-catalog';
import { MAX_RIDE_TRACES, emptyRideTraceRow, type RideTraceRow } from '@/app/lib/ride-traces';
import { traceOptionLabel, useTraceLinks } from '../../events/components/useTraceLinks';
import { traceLabelOptions, useTraceLabelChoices } from '../../events/components/EventTraceFields';
import { Select } from '@/app/components/ui/Select';
import { rideWindFrom, rideWindowHours, type NoWindReason, type RideWind } from '@/app/lib/ride-wind';
import RideWindAdvice, { TraceWindFit } from './RideWindAdvice';
import { useRideForecast } from './useRideForecast';

/** Rides listed before "show all": about two months of weekends. */
const FIRST_ROWS = 8;

const selectClass = adminInputClass;

/** The trace fields the server stores for a ride: a catalog trace by id, a hand-typed link as is. */
interface TracePayload {
  label: string;
  traceId?: string;
  gpxUrl?: string;
}

/** Rows that carry a link, as the PUT sends them (empty rows are the spare line of the form). */
function toPayload(rows: RideTraceRow[]): TracePayload[] {
  return rows
    .filter((r) => r.traceId || r.gpxUrl)
    .map((r) => ({ label: r.label.trim(), ...(r.traceId ? { traceId: r.traceId } : { gpxUrl: r.gpxUrl }) }));
}

/** Rows plus one empty line, so a ride without trace shows a picker. */
const withSpareRow = (rows: RideTraceRow[]): RideTraceRow[] => (rows.length > 0 ? rows : [emptyRideTraceRow()]);

/** Select value of a hand-typed link: kept as is until another trace is picked. */
const MANUAL = '__manual__';

/** What the ride follows now, in words: one line per trace, "GR1 : name" when it has a label. */
function currentTraceLines(rows: RideTraceRow[], traces: CatalogTraceOption[]): string[] {
  return rows.map((r) => {
    const name = r.traceId
      ? (traces.find((t) => t.id === r.traceId)?.name ?? 'Trace liée absente du catalogue')
      : 'Lien saisi à la main';
    return r.label ? `${r.label} : ${name}` : name;
  });
}

const labelClass = adminLabelClass;

/** Quiet route-red text button (« Retirer »), as on the ride form. */
const removeClass =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-sm px-3 font-narrow text-xs font-bold uppercase tracking-wider text-brand-strong transition-colors duration-150 hover:bg-brand/10 dark:text-brand-soft';

interface RowProps {
  row: EventTraceRow;
  traces: CatalogTraceOption[];
  onSaved: (row: EventTraceRow) => void;
  /** Forecast wind over the ride; null while the forecast loads or when it cannot be read. */
  wind: RideWind | { reason: NoWindReason } | null;
}

/**
 * One upcoming ride: its traces, one per group or distance (like the ride form), picked from the
 * catalogue and saved together with one explicit button.
 */
function EventTraceRowForm({ row, traces, onSaved, wind }: RowProps): React.ReactElement {
  const saved = row.traces;
  const baselineSig = JSON.stringify(toPayload(saved));
  const [rows, setRows] = useState(() => withSpareRow(saved));
  const [seen, setSeen] = useState(baselineSig);
  const [saving, setSaving] = useState(false);
  // Rows changed from outside (the catalogue backfill): start again from what is stored. A save
  // made here lands in the same state, so it keeps the form (and the focus) as it is.
  if (seen !== baselineSig) {
    setSeen(baselineSig);
    if (JSON.stringify(toPayload(rows)) !== baselineSig) setRows(withSpareRow(saved));
  }

  const { groupNames, distanceNames } = useTraceLabelChoices(row.distances);
  const addButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<number | 'add' | null>(null);
  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    if (target === 'add') addButton.current?.focus();
    else document.getElementById(`ride-${row.id}-label-${target}`)?.focus();
  });

  const payload = toPayload(rows);
  const unchanged = JSON.stringify(payload) === baselineSig;
  const several = rows.length > 1;
  const date = formatFrenchDate(row.isoDate);
  const headingId = `ride-${row.id}-title`;
  const lines = currentTraceLines(saved, traces);

  const update = (index: number, next: RideTraceRow): void =>
    setRows(rows.map((r, i) => (i === index ? next : r)));
  const pick = (index: number, value: string): void => {
    if (value === MANUAL) return;
    const current = rows[index];
    const trace = traces.find((t) => t.id === value);
    // "Aucune": the trace and its link go; a link typed by hand is re-entered on the ride's form.
    update(index, trace ? { ...current, traceId: trace.id, gpxUrl: trace.link } : { ...current, traceId: '', gpxUrl: '' });
  };
  const remove = (index: number): void => {
    setRows(withSpareRow(rows.filter((_, i) => i !== index)));
    pendingFocus.current = 'add';
  };
  const add = (): void => {
    setRows([...rows, emptyRideTraceRow()]);
    pendingFocus.current = rows.length;
  };
  // A trace of the wind advice: it fills the first empty line, else it replaces the main trace.
  // Nothing is stored before « Lier » / « Enregistrer », as with a trace picked in the list.
  const takeSuggested = (traceId: string): void => {
    const empty = rows.findIndex((r) => !r.traceId && !r.gpxUrl);
    pick(empty === -1 ? 0 : empty, traceId);
  };
  const rideWind = wind && !('reason' in wind) ? wind : null;

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (unchanged || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/events/${encodeURIComponent(row.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // The whole list: a trace left out of it is removed from the ride, with its link.
        body: JSON.stringify({ traces: payload }),
      });
      if (!res.ok) {
        const body = [400, 404, 422].includes(res.status) ? await res.json().catch(() => null) : null;
        toast.error(body?.error || "Impossible d'enregistrer les traces de cette sortie");
        return;
      }
      const next = rows
        .filter((r) => r.traceId || r.gpxUrl)
        .map((r) => ({ label: r.label.trim(), traceId: r.traceId, gpxUrl: r.gpxUrl }));
      const [main] = next;
      onSaved({
        ...row,
        traces: next,
        traceId: main?.traceId || undefined,
        gpxUrl: main?.gpxUrl || undefined,
      });
      if (next.length === 0) {
        toast.success(`${saved.length > 1 ? 'Traces retirées' : 'Trace retirée'} de la sortie du ${date}`);
      } else if (next.length === 1 && main.traceId) {
        const name = traces.find((t) => t.id === main.traceId)?.name ?? 'Trace';
        toast.success(`« ${name} » liée à la sortie du ${date}`);
      } else {
        toast.success(`${next.length} traces enregistrées pour la sortie du ${date}`);
      }
    } catch (error) {
      console.error('Error linking traces:', error);
      toast.error("Impossible d'enregistrer les traces de cette sortie");
    } finally {
      setSaving(false);
    }
  };

  return (
    <li>
      <form
        onSubmit={submit}
        aria-labelledby={headingId}
        className="grid gap-x-8 gap-y-4 px-5 py-4 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
      >
        {/* The ride, read like a « Feuille de route » row: date, place, distances, what it follows now. */}
        <div className="min-w-0 space-y-0.5 text-xs">
          <p id={headingId} className="flex flex-wrap items-center gap-2">
            <span className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2">
              {date}
            </span>
            {row.group && (
              <Badge variant="paper" size="sm">
                {row.group}
              </Badge>
            )}
          </p>
          <p className="truncate font-bold text-ink dark:text-snow">{row.location || 'Lieu à préciser'}</p>
          {row.distances && (
            <p className="tabular-nums text-ink-3 dark:text-snow-3">Distances : {row.distances}</p>
          )}
          <p className="pt-1 text-ink-3 dark:text-snow-3">
            Actuellement :{' '}
            {lines.length === 0 ? (
              <span className="font-semibold">Aucune trace</span>
            ) : (
              lines.map((line, i) => (
                <span key={i} className="block font-semibold">
                  {line}
                  <TraceWindFit
                    trace={saved[i]?.traceId ? traces.find((t) => t.id === saved[i].traceId) : undefined}
                    wind={rideWind}
                  />
                </span>
              ))
            )}
          </p>
        </div>

        <div className="min-w-0 space-y-3">
          <RideWindAdvice
            isoDate={row.isoDate}
            wind={wind}
            traces={traces}
            distances={row.distances}
            picked={rows.map((r) => r.traceId).filter(Boolean)}
            onUse={takeSuggested}
          />
          {rows.map((r, index) => {
            const linked = r.traceId ? traces.find((t) => t.id === r.traceId) : undefined;
            const manual = !r.traceId && r.gpxUrl !== '';
            const labelId = `ride-${row.id}-label-${index}`;
            const selectId = `ride-${row.id}-trace-${index}`;
            return (
              <div
                key={index}
                role="group"
                aria-label={several ? `Trace ${index + 1}${index === 0 ? ' · principale' : ''}` : 'Trace'}
                className={
                  several
                    ? 'grid gap-3 rounded-md border border-line bg-paper-2 p-3 dark:border-night-line dark:bg-night sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-end'
                    : 'grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:items-end'
                }
              >
                {/* Always shown, even for one trace: the group or distance is what members read next to it. */}
                <div className="min-w-0">
                  <label htmlFor={labelId} className={labelClass}>
                    Groupe ou distance
                  </label>
                  <Select
                    id={labelId}
                    name={`traces[${index}][label]`}
                    value={r.label}
                    onChange={(e) => update(index, { ...r, label: e.target.value })}
                    className={selectClass}
                    options={traceLabelOptions({ label: r.label, groupNames, distanceNames })}
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor={selectId} className={labelClass}>
                    Trace du catalogue
                  </label>
                  <Select
                    id={selectId}
                    name={`traces[${index}][traceId]`}
                    value={manual ? MANUAL : r.traceId}
                    onChange={(e) => pick(index, e.target.value)}
                    className={selectClass}
                  >
                    <option value="">Aucune trace du catalogue</option>
                    {manual && <option value={MANUAL}>Lien saisi à la main (conservé)</option>}
                    {r.traceId && !linked && <option value={r.traceId}>Trace liée absente du catalogue</option>}
                    {traces.map((trace) => (
                      <option key={trace.id} value={trace.id}>
                        {traceOptionLabel(trace)}
                      </option>
                    ))}
                  </Select>
                  {manual && (
                    <p className="mt-1 truncate font-narrow tabular-nums text-xs text-ink-3 dark:text-snow-3" title={r.gpxUrl}>
                      {r.gpxUrl}
                    </p>
                  )}
                </div>
                {several && (
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`Retirer la trace ${index + 1}`}
                    className={removeClass}
                  >
                    <TrashIcon className="h-4 w-4" aria-hidden="true" />
                    Retirer
                  </button>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              ref={addButton}
              type="button"
              onClick={add}
              disabled={rows.length >= MAX_RIDE_TRACES}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-dashed border-line-strong px-4 py-2 font-narrow text-xs font-bold uppercase tracking-wider text-ink transition-colors duration-150 hover:border-brand hover:text-brand-strong disabled:opacity-50 disabled:hover:border-line-strong disabled:hover:text-ink dark:border-night-line dark:text-snow"
            >
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              {rows.length >= MAX_RIDE_TRACES
                ? `${MAX_RIDE_TRACES} traces au plus`
                : 'Ajouter une trace (autre groupe ou distance)'}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {/* Reminder: a route missing from the catalogue can be added first, then linked here. */}
              <Link
                href="/admin/add-trace"
                title="Le parcours n'est pas dans le catalogue ? Ajoutez-le, puis liez-le ici."
                className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
              >
                <PlusIcon className="h-4 w-4" aria-hidden="true" />
                Nouvelle trace
              </Link>
              <button
                type="submit"
                disabled={unchanged || saving}
                className={cn(buttonVariants({ variant: 'admin-primary', size: 'sm' }), 'disabled:cursor-not-allowed disabled:opacity-50')}
              >
                <LinkIcon className="h-4 w-4" aria-hidden="true" />
                {saving
                  ? 'Enregistrement…'
                  : payload.length === 0 && saved.length > 0
                    ? 'Retirer'
                    : saved.length === 0
                      ? 'Lier'
                      : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </li>
  );
}

/** Calls of the backfill route at most, a few seconds each (a run stops earlier when done). */
const MAX_BACKFILL_CALLS = 40;

const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;

/**
 * "Traces des sorties → catalogue" (#263): adds to the club catalogue the trace links already
 * typed on calendar rides (past and upcoming) and links each ride to its catalog trace. New
 * links are added when a ride is saved; this button catches up the older ones.
 */
function RideTraceBackfill({ onDone }: { onDone: () => void }): React.ReactElement {
  const [running, setRunning] = useState(false);

  const run = async (): Promise<void> => {
    if (running) return;
    setRunning(true);
    const total = { linked: 0, created: 0, remaining: 0 };
    try {
      for (let call = 0; call < MAX_BACKFILL_CALLS; call++) {
        const res = await fetch('/api/admin/events/trace-catalog', { method: 'POST' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const report = (await res.json()) as BackfillReport;
        total.linked += report.linked;
        total.created += report.created;
        total.remaining = report.remaining;
        // Done, or nothing linked in this call (only rides the catalogue refused are left).
        if (report.remaining === 0 || report.linked === 0) break;
      }
      if (total.linked === 0 && total.remaining === 0) {
        toast.success('Toutes les traces des sorties sont déjà dans le catalogue.');
      } else {
        const summary = `${plural(total.linked, 'sortie')} liée${total.linked > 1 ? 's' : ''} · ${plural(
          total.created,
          'trace'
        )} ajoutée${total.created > 1 ? 's' : ''} au catalogue`;
        if (total.remaining > 0) {
          toast.warning(`${summary} · ${total.remaining} à reprendre : relancez plus tard.`);
        } else {
          toast.success(summary);
        }
      }
      onDone();
    } catch (error) {
      console.error('Error adding ride traces to the catalogue:', error);
      toast.error("Impossible d'ajouter les traces des sorties au catalogue");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 border-b border-line bg-paper-2 px-5 py-3 dark:border-night-line dark:bg-night sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-ink-3 dark:text-snow-3 sm:max-w-[60ch]">
        Les liens saisis sur les sorties déjà enregistrées, passées et à venir, rejoignent le catalogue public.
      </p>
      <button
        type="button"
        onClick={run}
        disabled={running}
        aria-busy={running}
        className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'shrink-0 disabled:cursor-not-allowed disabled:opacity-50')}
      >
        <ArrowPathIcon className={`h-4 w-4 text-brand ${running ? 'animate-spin' : ''}`} aria-hidden="true" />
        {running ? 'Ajout en cours…' : 'Ajouter les traces des sorties au catalogue'}
      </button>
    </div>
  );
}

/**
 * "Lier une trace à une sortie" (#255): links a trace of the catalogue to an upcoming ride of
 * the calendar. The ride then shows the trace everywhere (calendar, poll, next ride), for
 * members only (#252). Needs the Événements & Sorties section: hidden without it.
 */
export default function EventTraceLinker(): React.ReactElement | null {
  const { status, traces, events, reload } = useTraceLinks();
  const forecast = useRideForecast(status === 'ready' && events.length > 0);
  // Rides saved here since the load, by id: the list shows them over the loaded rows.
  const [saved, setSaved] = useState<Record<string, EventTraceRow>>({});
  const [showAll, setShowAll] = useState(false);

  if (status === 'denied') return null;

  const rows = events.map((e) => saved[e.id] ?? e);
  const visible = showAll ? rows : rows.slice(0, FIRST_ROWS);
  const saveRow = (next: EventTraceRow): void => setSaved((all) => ({ ...all, [next.id]: next }));

  return (
    <section
      id="traces-event-links-section"
      aria-labelledby="traces-event-links-title"
      className={cn(adminBandClass, 'overflow-hidden')}
    >
      <div className={cn(adminPanelHeadClass, 'px-5 py-4')}>
        <div className="min-w-0">
          <h2 id="traces-event-links-title" className={adminBandTitleClass}>
            Lier une trace à une sortie
          </h2>
          <p className={cn(adminPanelSubtitleClass, 'max-w-[72ch]')}>
            Une trace par groupe ou distance : son lien GPX devient celui de la sortie (calendrier, sondage,
            prochain rendez-vous). La première est la trace principale.
          </p>
        </div>
        {status === 'ready' && (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <span className={cn(adminEyebrowClass, 'tabular-nums')}>{pluralize(rows.length, 'sortie')} à venir</span>
            {rows.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-3 dark:text-snow-3" aria-live="polite">
                {forecast.status === 'loading' && 'Vent : lecture de la prévision…'}
                {forecast.status === 'error' && 'Vent : prévision indisponible.'}
                {forecast.status === 'ready' && forecast.fetchedAt && (
                  <span className="tabular-nums">
                    Vent : prévision Open-Meteo de{' '}
                    {forecast.fetchedAt.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
                {forecast.status !== 'loading' && (
                  <button type="button" onClick={forecast.refresh} className={cn(adminTextLinkClass, 'min-h-11')}>
                    <ArrowPathIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    Actualiser le vent
                  </button>
                )}
              </p>
            )}
          </div>
        )}
      </div>

      {status === 'ready' && (
        <RideTraceBackfill
          onDone={() => {
            // Show the rides as the backfill left them.
            setSaved({});
            reload();
          }}
        />
      )}

      {status === 'loading' && (
        <div className="flex items-center justify-center py-10">
          <Spinner size="md" />
        </div>
      )}

      {status === 'error' && (
        <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3" role="alert">
          Impossible de charger le catalogue et le calendrier. Réessayez plus tard.
        </p>
      )}

      {status === 'ready' && rows.length === 0 && (
        <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">
          Aucune sortie à venir dans le calendrier.{' '}
          <Link href="/admin/events/new" className="font-semibold text-brand-strong hover:underline dark:text-brand-soft">
            Ajouter une sortie
          </Link>
        </p>
      )}

      {status === 'ready' && rows.length > 0 && traces.length === 0 && (
        <p className="border-b border-line px-5 py-3 text-xs text-ink-3 dark:border-night-line dark:text-snow-3">
          Aucune trace du catalogue n&apos;a de fichier GPX ni de lien de carte.
        </p>
      )}

      {status === 'ready' && rows.length > 0 && (
        <>
          <ul className={adminLedgerClass}>
            {visible.map((row) => (
              <EventTraceRowForm
                key={row.id}
                row={row}
                traces={traces}
                onSaved={saveRow}
                wind={
                  forecast.status === 'ready'
                    ? rideWindFrom(forecast.hourly, row.isoDate, row.departure, rideWindowHours(row.distances))
                    : null
                }
              />
            ))}
          </ul>
          {rows.length > FIRST_ROWS && (
            <div className="border-t border-line px-5 py-3 dark:border-night-line">
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                aria-expanded={showAll}
                className={cn(adminTextLinkClass, 'min-h-11')}
              >
                {showAll ? 'Afficher moins de sorties' : `Afficher les ${rows.length} sorties`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
