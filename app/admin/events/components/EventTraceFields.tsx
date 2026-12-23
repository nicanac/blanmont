'use client';

import React, { useEffect, useRef } from 'react';
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import type { CatalogTraceOption } from '@/app/lib/event-trace';
import {
  MAX_RIDE_TRACES,
  emptyRideTraceRow,
  traceLabelSuggestions,
  type RideTraceRow,
} from '@/app/lib/ride-traces';
import { adminInputClass, adminLabelClass } from '@/app/admin/components/admin-field-classes';
import { TraceLinkFeedback, useTraceLinkCheck } from '@/app/admin/components/TraceLinkValidator';
import { classifyTraceLink, isBlockingTraceLink } from '@/app/lib/trace-link-validation';
import { cn } from '@/app/utils/cn';
import { traceOptionLabel, useTraceLinks, type TraceLinksStatus } from './useTraceLinks';
import { Select, type SelectOption } from '@/app/components/ui/Select';

/** One trace of a ride in the event forms: what a group or a distance rides. */
export type EventTraceValue = RideTraceRow;

interface EventTraceFieldsProps {
  /** The ride's traces, main trace first (at least one row). */
  value: EventTraceValue[];
  onChange: (next: EventTraceValue[]) => void;
  /** The ride's announced distances ("65-85-105"): offered as trace labels. */
  distances?: string;
  /** Optional map of row index -> live-resolved blocking error message (e.g. short links). */
  onLiveBlockedChange?: (blocked: Record<number, string>) => void;
}

/**
 * Returns the first manually entered trace row that fails validation, or `null` when all are valid.
 * Combines instant static URL checks with any live-resolved blocking messages (such as `strava.app.link`).
 */
export function firstInvalidEventTrace(
  rows: readonly EventTraceValue[],
  liveBlocked?: Readonly<Record<number, string>>
): { index: number; message: string } | null {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.traceId) continue;
    const liveMsg = liveBlocked?.[i];
    if (liveMsg) return { index: i, message: liveMsg };
    const check = classifyTraceLink(row.gpxUrl, { context: 'event' });
    if (isBlockingTraceLink(check)) {
      return { index: i, message: check!.message };
    }
  }
  return null;
}

/** Moves keyboard focus to the `gpxUrl` field of the given trace row index. */
export function focusEventTraceField(index: number): void {
  const suffix = index === 0 ? '' : `-${index}`;
  document.getElementById(`gpxUrl${suffix}`)?.focus();
}

/** The shared admin field: same height, fill and focus ring as every other admin input. */
const fieldClass = adminInputClass;

interface TraceLabelOptionsProps {
  label: string;
  groupNames: string[];
  distanceNames: string[];
}

/** The choices of a trace's "Groupe ou distance" select: the club's groups, then the ride's distances. */
export function traceLabelOptions({ label, groupNames, distanceNames }: TraceLabelOptionsProps): SelectOption[] {
  // A label typed before this list existed stays selectable instead of being dropped.
  const kept = label !== '' && !groupNames.includes(label) && !distanceNames.includes(label);
  return [
    { value: '', label: 'Choisir un groupe ou une distance' },
    ...(kept ? [{ value: label, label }] : []),
    ...groupNames.map((name) => ({ value: name, label: name, group: 'Groupes' })),
    ...distanceNames.map((name) => ({ value: name, label: name, group: 'Distances de la sortie' })),
  ];
}

/** The label choices for a ride: configured group names, then its announced distances. */
export function useTraceLabelChoices(distances?: string): { groupNames: string[]; distanceNames: string[] } {
  const { settings } = useGroupLabels();
  const groupNames = traceLabelSuggestions(
    settings.groups.map((g) => g.label),
    undefined
  );
  const distanceNames = traceLabelSuggestions([], distances).filter((d) => !groupNames.includes(d));
  return { groupNames, distanceNames };
}

interface TraceRowProps {
  index: number;
  row: EventTraceValue;
  /** Several rows: each one shows a remove button (the label field is always shown). */
  several: boolean;
  status: TraceLinksStatus;
  traces: CatalogTraceOption[];
  /** Configured group names ("GR1"…): the label choices. */
  groupNames: string[];
  /** The ride's announced distances ("60 km"), offered after the groups. */
  distanceNames: string[];
  onChange: (row: EventTraceValue) => void;
  onRemove: () => void;
  onLiveErrorChange?: (index: number, message: string | null) => void;
}

/**
 * One trace: a trace of the catalogue, whose link the server copies into the ride (#255), or a
 * link typed by hand (Garmin, Strava, Komoot, .gpx file). Row 0 keeps the historical ids.
 */
function TraceRow({
  index,
  row,
  several,
  status,
  traces,
  groupNames,
  distanceNames,
  onChange,
  onRemove,
  onLiveErrorChange,
}: TraceRowProps): React.ReactElement {
  const suffix = index === 0 ? '' : `-${index}`;
  const linked = row.traceId ? traces.find((t) => t.id === row.traceId) : undefined;
  const {
    status: checkStatus,
    result: checkResult,
    isBlocked,
    checkUrl,
  } = useTraceLinkCheck({
    url: row.gpxUrl,
    context: 'event',
    disabled: Boolean(row.traceId),
  });

  useEffect(() => {
    if (!onLiveErrorChange) return;
    onLiveErrorChange(index, isBlocked && checkResult ? checkResult.message : null);
  }, [index, isBlocked, checkResult, onLiveErrorChange]);

  const feedbackId = `gpxUrl${suffix}-feedback`;
  const hintId = `gpxUrl${suffix}-hint`;
  const hasFeedback =
    checkStatus === 'checking' ||
    Boolean(checkResult && (checkResult.severity !== 'ok' || checkResult.message));

  const pickTrace = (traceId: string): void => {
    const trace = traces.find((t) => t.id === traceId);
    // Back to "typed by hand": the field starts empty rather than keeping the trace's link.
    onChange(trace ? { ...row, traceId: trace.id, gpxUrl: trace.link } : { ...row, traceId: '', gpxUrl: '' });
  };

  const catalogHint =
    status === 'loading'
      ? 'Chargement du catalogue…'
      : status === 'ready'
        ? 'La sortie prend le lien GPX de la trace choisie. « Aucune » pour saisir un lien à la main.'
        : 'Catalogue indisponible : saisissez le lien à la main.';

  const fields = (
    <>
      <div className="md:col-span-2">
        <label htmlFor={`traceLabel${suffix}`} className={adminLabelClass}>
          Groupe ou distance
        </label>
        <Select
          id={`traceLabel${suffix}`}
          name={`traces[${index}][label]`}
          value={row.label}
          onChange={(e) => onChange({ ...row, label: e.target.value })}
          aria-describedby={`traceLabel${suffix}-hint`}
          className={fieldClass}
          options={traceLabelOptions({ label: row.label, groupNames, distanceNames })}
        />
        <p id={`traceLabel${suffix}-hint`} className="mt-1 text-xs text-ink-3 dark:text-snow-3">
          Ce que les membres lisent à côté du bouton de téléchargement.
        </p>
      </div>

      {/* Catalog trace */}
      <div className="md:col-span-2">
        <label htmlFor={`traceId${suffix}`} className={adminLabelClass}>
          Trace du catalogue
        </label>
        <Select
          id={`traceId${suffix}`}
          name={`traces[${index}][traceId]`}
          value={row.traceId}
          onChange={(e) => pickTrace(e.target.value)}
          disabled={status !== 'ready'}
          aria-describedby={`traceId${suffix}-hint`}
          className={`${fieldClass} disabled:opacity-60`}
        >
          <option value="">Aucune (lien saisi à la main)</option>
          {row.traceId && !linked && (
            // Linked trace no longer in the catalogue (deleted or without link): keep it selectable.
            <option value={row.traceId}>Trace liée absente du catalogue</option>
          )}
          {traces.map((trace) => (
            <option key={trace.id} value={trace.id}>
              {traceOptionLabel(trace)}
            </option>
          ))}
        </Select>
        <p id={`traceId${suffix}-hint`} className="mt-1 text-xs text-ink-3 dark:text-snow-3" aria-live="polite">
          {catalogHint}
        </p>
      </div>

      {/* GPX / Garmin / Strava trace link */}
      <div className="md:col-span-2">
        <label htmlFor={`gpxUrl${suffix}`} className={adminLabelClass}>
          Lien de la trace / GPX (Garmin, Strava, Komoot ou URL de fichier .gpx)
        </label>
        <input
          type="url"
          inputMode="url"
          id={`gpxUrl${suffix}`}
          name={`traces[${index}][gpxUrl]`}
          value={row.gpxUrl}
          // Unlocked when the catalogue cannot load, so a linked ride can still be fixed by hand.
          readOnly={Boolean(row.traceId) && status !== 'error'}
          onChange={(e) => onChange({ ...row, traceId: '', gpxUrl: e.target.value })}
          onBlur={() => void checkUrl()}
          onPaste={(e) => {
            const pasted = e.clipboardData?.getData('text')?.trim();
            if (pasted && /^https?:\/\//i.test(pasted)) {
              void checkUrl(pasted);
            }
          }}
          aria-invalid={isBlocked ? 'true' : 'false'}
          aria-describedby={hasFeedback ? `${hintId} ${feedbackId}` : hintId}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className={cn(
            fieldClass,
            'font-narrow tabular-nums read-only:text-ink-3 dark:read-only:text-snow-3',
            isBlocked && 'border-brand focus:border-brand focus:ring-brand'
          )}
          placeholder="https://connect.garmin.com/modern/course/... ou https://www.strava.com/routes/..."
        />
        <p id={hintId} className="mt-1 text-xs text-ink-3 dark:text-snow-3">
          {row.traceId
            ? 'Lien repris de la trace du catalogue. Choisissez « Aucune » pour le modifier.'
            : 'Ce lien sera accessible aux membres sur le calendrier, le sondage et le bloc « Prochain Rendez-vous » pour télécharger ou visualiser la trace.'}
        </p>
        <TraceLinkFeedback id={feedbackId} status={checkStatus} result={checkResult} />
      </div>
    </>
  );

  if (!several) return fields;

  return (
    <fieldset className="md:col-span-2 grid gap-4 md:grid-cols-2 rounded-md border border-line bg-paper-2 p-4 dark:border-night-line dark:bg-night">
      <legend className="px-1 font-narrow text-xs font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2">
        Trace {index + 1}
        {index === 0 ? ' · principale' : ''}
      </legend>
      {fields}
      <div className="md:col-span-2 flex justify-end">
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-3 font-narrow text-xs font-bold uppercase tracking-wider text-brand-strong hover:bg-brand/10 transition-colors duration-150 dark:text-brand-soft"
        >
          <TrashIcon className="h-4 w-4" aria-hidden="true" />
          Retirer la trace {index + 1}
        </button>
      </div>
    </fieldset>
  );
}

/**
 * Traces of a ride in the event forms: one per group or distance, like FFBC rides (the first
 * one is the main trace every single-trace reader shows). A ride with one trace looks as before.
 */
export default function EventTraceFields({
  value,
  onChange,
  distances,
  onLiveBlockedChange,
}: EventTraceFieldsProps): React.ReactElement {
  const { status, traces } = useTraceLinks();
  const { groupNames, distanceNames } = useTraceLabelChoices(distances);
  const rows = value.length > 0 ? value : [emptyRideTraceRow()];
  const several = rows.length > 1;
  const liveBlockedRef = useRef<Record<number, string>>({});

  const handleLiveErrorChange = React.useCallback(
    (index: number, message: string | null): void => {
      if (!onLiveBlockedChange) return;
      const prev = liveBlockedRef.current[index] ?? null;
      if (prev === message) return;
      const next = { ...liveBlockedRef.current };
      if (message) next[index] = message;
      else delete next[index];
      liveBlockedRef.current = next;
      onLiveBlockedChange(next);
    },
    [onLiveBlockedChange]
  );

  // Keyboard focus follows the list: a new row's first field, or "Ajouter" after a removal.
  // Set by add/remove, applied once the parent has rendered the new list.
  const addButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<number | 'add' | null>(null);
  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    const field = target === 'add' ? addButton.current : document.getElementById(`traceLabel${target === 0 ? '' : `-${target}`}`);
    // An earlier render's effect can run first, before the new row is there: keep the request for the next one.
    if (!field) return;
    pendingFocus.current = null;
    field.focus();
  });

  const update = (index: number, row: EventTraceValue): void =>
    onChange(rows.map((r, i) => (i === index ? row : r)));
  const remove = (index: number): void => {
    const next = rows.filter((_, i) => i !== index);
    onChange(next.length > 0 ? next : [emptyRideTraceRow()]);
    pendingFocus.current = 'add';
  };
  const add = (): void => {
    onChange([...rows, emptyRideTraceRow()]);
    pendingFocus.current = rows.length;
  };

  return (
    <>
      {rows.map((row, index) => (
        <TraceRow
          key={index}
          index={index}
          row={row}
          several={several}
          status={status}
          traces={traces}
          groupNames={groupNames}
          distanceNames={distanceNames}
          onChange={(next) => update(index, next)}
          onRemove={() => remove(index)}
          onLiveErrorChange={onLiveBlockedChange ? handleLiveErrorChange : undefined}
        />
      ))}

      <div className="md:col-span-2">
        <button
          ref={addButton}
          type="button"
          onClick={add}
          disabled={rows.length >= MAX_RIDE_TRACES}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-dashed border-line-strong dark:border-night-line px-4 py-2 font-narrow text-xs font-bold uppercase tracking-wider text-ink dark:text-snow hover:border-brand hover:text-brand-strong disabled:opacity-50 disabled:hover:border-line-strong disabled:hover:text-ink transition-colors duration-150"
        >
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          Ajouter une trace (autre groupe ou distance)
        </button>
        <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">
          {rows.length >= MAX_RIDE_TRACES
            ? `${MAX_RIDE_TRACES} traces au plus par sortie.`
            : 'Une trace par groupe ou par distance, comme les sorties FFBC. Nommez chacune (« GR1 », « 110 km »).'}
        </p>
      </div>
    </>
  );
}
