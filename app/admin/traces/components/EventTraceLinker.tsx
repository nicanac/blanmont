'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowPathIcon, CalendarDaysIcon, LinkIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Spinner } from '@/app/components/ui/Spinner';
import { formatFrenchDate } from '@/app/utils/date';
import type { CatalogTraceOption, EventTraceRow } from '@/app/lib/event-trace';
import type { BackfillReport } from '@/app/lib/event-trace-catalog';
import { MAX_RIDE_TRACES, emptyRideTraceRow, type RideTraceRow } from '@/app/lib/ride-traces';
import { traceOptionLabel, useTraceLinks } from '../../events/components/useTraceLinks';
import { TraceLabelOptions, useTraceLabelChoices } from '../../events/components/EventTraceFields';

/** Rides listed before "show all": about two months of weekends. */
const FIRST_ROWS = 8;

const selectClass =
  'w-full min-h-[44px] rounded-sm border border-line dark:border-night-line bg-paper-2 dark:bg-night px-3 py-2 text-sm text-ink dark:text-snow focus:border-brand focus:outline-hidden transition-colors duration-150';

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

const labelClass =
  'mb-1 block font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3';

interface RowProps {
  row: EventTraceRow;
  traces: CatalogTraceOption[];
  onSaved: (row: EventTraceRow) => void;
}

/**
 * One upcoming ride: its traces, one per group or distance (like the ride form), picked from the
 * catalogue and saved together with one explicit button.
 */
function EventTraceRowForm({ row, traces, onSaved }: RowProps): React.ReactElement {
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
        className="grid gap-x-8 gap-y-4 p-5 sm:px-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]"
      >
        <div className="min-w-0 space-y-1">
          <p id={headingId} className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-sm text-ink dark:text-snow font-semiwide tabular-nums">{date}</span>
            {row.group && (
              <span className="rounded-full bg-paper-2 dark:bg-night border border-line dark:border-night-line px-2.5 py-0.5 text-xs font-semibold text-ink-3 dark:text-snow-3">
                {row.group}
              </span>
            )}
          </p>
          <p className="truncate text-sm text-ink-2 dark:text-snow-2">{row.location || 'Lieu à préciser'}</p>
          {row.distances && (
            <p className="text-xs text-ink-3 dark:text-snow-3 tabular-nums">Distances : {row.distances}</p>
          )}
          <p className="text-xs text-ink-3 dark:text-snow-3">
            Actuellement :{' '}
            {lines.length === 0 ? (
              <span className="font-semibold">Aucune trace</span>
            ) : (
              lines.map((line, i) => (
                <span key={i} className="block font-semibold">
                  {line}
                </span>
              ))
            )}
          </p>
        </div>

        <div className="min-w-0 space-y-3">
          {rows.map((r, index) => {
            const linked = r.traceId ? traces.find((t) => t.id === r.traceId) : undefined;
            const manual = !r.traceId && r.gpxUrl !== '';
            const showLabel = several || r.label !== '';
            const labelId = `ride-${row.id}-label-${index}`;
            const selectId = `ride-${row.id}-trace-${index}`;
            return (
              <div
                key={index}
                role="group"
                aria-label={several ? `Trace ${index + 1}${index === 0 ? ' · principale' : ''}` : 'Trace'}
                className={
                  several
                    ? 'grid gap-3 rounded-sm border border-line dark:border-night-line p-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-end'
                    : 'grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:items-end'
                }
              >
                {showLabel && (
                  <div className="min-w-0">
                    <label htmlFor={labelId} className={labelClass}>
                      Groupe ou distance
                    </label>
                    <select
                      id={labelId}
                      name={`traces[${index}][label]`}
                      value={r.label}
                      onChange={(e) => update(index, { ...r, label: e.target.value })}
                      className={selectClass}
                    >
                      <TraceLabelOptions label={r.label} groupNames={groupNames} distanceNames={distanceNames} />
                    </select>
                  </div>
                )}
                <div className={`min-w-0 ${showLabel ? '' : 'sm:col-span-2'}`}>
                  <label htmlFor={selectId} className={labelClass}>
                    Trace du catalogue
                  </label>
                  <select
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
                  </select>
                  {manual && (
                    <p className="mt-1 truncate font-mono text-xs text-ink-3 dark:text-snow-3" title={r.gpxUrl}>
                      {r.gpxUrl}
                    </p>
                  )}
                </div>
                {several && (
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`Retirer la trace ${index + 1}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-sm px-3 text-xs font-semibold text-brand hover:bg-brand/10 transition-colors duration-150"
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-dashed border-line-strong dark:border-night-line px-4 py-2 text-xs font-semibold text-ink dark:text-snow hover:border-brand hover:text-brand disabled:opacity-50 disabled:hover:border-line-strong disabled:hover:text-ink transition-colors duration-150"
            >
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              {rows.length >= MAX_RIDE_TRACES
                ? `${MAX_RIDE_TRACES} traces au plus`
                : 'Ajouter une trace (autre groupe ou distance)'}
            </button>
            <button
              type="submit"
              disabled={unchanged || saving}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm bg-brand px-5 py-2 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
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
    <div className="flex flex-col gap-3 border-b border-line dark:border-night-line px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed sm:max-w-[60ch]">
        Un lien saisi sur une sortie rejoint le catalogue public des traces à l&apos;enregistrement.
        Ajoutez aussi les liens des sorties déjà enregistrées, passées et à venir.
      </p>
      <button
        type="button"
        onClick={run}
        disabled={running}
        aria-busy={running}
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-sm border border-line dark:border-night-line bg-paper dark:bg-night-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink dark:text-white hover:bg-paper-2 dark:hover:bg-night-3 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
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
      className="rounded-sm border border-line dark:border-night-line bg-paper dark:bg-night-2 overflow-hidden"
    >
      <div className="border-b border-line dark:border-night-line px-6 py-4 bg-paper-2 dark:bg-night space-y-1">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="traces-event-links-title"
            className="text-xs font-bold uppercase tracking-wider text-ink dark:text-snow font-mono"
          >
            Lier une trace à une sortie
          </h2>
          {status === 'ready' && (
            <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 font-mono tabular-nums">
              {rows.length} sorties à venir
            </span>
          )}
        </div>
        <p className="text-xs text-ink-3 dark:text-snow-3 leading-relaxed">
          Choisissez une trace du catalogue pour une sortie du calendrier, une par groupe ou par
          distance : son lien GPX devient la trace de la sortie (calendrier, sondage, prochain
          rendez-vous), visible des membres connectés. La première est la trace principale.
        </p>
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
        <p className="px-6 py-6 text-sm text-ink-3 dark:text-snow-3" role="alert">
          Impossible de charger le catalogue et le calendrier. Réessayez plus tard.
        </p>
      )}

      {status === 'ready' && rows.length === 0 && (
        <div className="flex flex-col items-start gap-3 px-6 py-6 text-sm text-ink-3 dark:text-snow-3">
          <p>Aucune sortie à venir dans le calendrier.</p>
          <Link
            href="/admin/events/new"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-line dark:border-night-line bg-paper dark:bg-night-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-ink dark:text-white hover:bg-paper-2 dark:hover:bg-night-3 transition-colors"
          >
            <CalendarDaysIcon className="h-4 w-4 text-brand" aria-hidden="true" />
            Ajouter une sortie
          </Link>
        </div>
      )}

      {status === 'ready' && rows.length > 0 && traces.length === 0 && (
        <p className="border-b border-line dark:border-night-line px-6 py-4 text-sm text-ink-3 dark:text-snow-3">
          Aucune trace du catalogue n&apos;a de fichier GPX ni de lien de carte.
        </p>
      )}

      {status === 'ready' && rows.length > 0 && (
        <>
          <ul className="divide-y divide-line/40 dark:divide-night-line">
            {visible.map((row) => (
              <EventTraceRowForm key={row.id} row={row} traces={traces} onSaved={saveRow} />
            ))}
          </ul>
          {rows.length > FIRST_ROWS && (
            <div className="border-t border-line dark:border-night-line px-6 py-3">
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                aria-expanded={showAll}
                className="min-h-[44px] text-xs font-semibold uppercase tracking-wider text-brand hover:text-brand-strong"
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
