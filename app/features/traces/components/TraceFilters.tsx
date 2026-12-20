'use client';

import { useId, useState } from 'react';
import { CheckIcon } from '@heroicons/react/20/solid';
import { cn } from '@/app/utils/cn';
import { BEARINGS, type ParsedDirection } from '@/app/utils/direction';
import {
  CLIMB_BANDS,
  DISTANCE_BANDS,
  directionLabel,
  toggleFacet,
  type CatalogueFilters,
  type FacetCounts,
  type FacetKey,
  type FacetOption,
} from '../lib/catalogue';
import { BearingArrow } from './TraceCard';

interface TraceFiltersProps {
  filters: CatalogueFilters;
  counts: FacetCounts;
  options: { starts: FacetOption[]; surfaces: FacetOption[] };
  onChange: (filters: CatalogueFilters) => void;
  /** Prefix for element ids, so the sidebar and the drawer can both be mounted. */
  idPrefix: string;
  wind?: { speed: number; direction: number; cardinal: string } | null;
  missingCounts?: { climb: number; direction: number };
}

const STARTS_SHOWN = 6;

/** A legend row that toggles one value: check square, label, optional hint, count. */
function FacetRow({
  label,
  hint,
  count,
  active,
  onToggle,
}: {
  label: string;
  hint?: string;
  count: number;
  active: boolean;
  onToggle: () => void;
}): React.ReactElement {
  const disabled = !active && count === 0;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={active}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        '-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-sm px-2 text-left transition-colors duration-150',
        'hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand dark:hover:bg-night-3',
        'disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent'
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded-[2px] border transition-colors duration-150',
          active
            ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
            : 'border-ink-3 bg-white dark:border-snow-3 dark:bg-night-2'
        )}
      >
        {active && <CheckIcon className="size-3" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm', active ? 'font-semibold text-ink dark:text-snow' : 'text-ink-2 dark:text-snow-2')}>
          {label}
        </span>
        {hint && <span className="block text-xs text-ink-3 dark:text-snow-3">{hint}</span>}
      </span>
      <span className="font-narrow text-xs font-bold tabular-nums text-ink-3 dark:text-snow-3">
        {count}
        <span className="sr-only"> parcours</span>
      </span>
    </button>
  );
}

function Section({
  title,
  children,
  aside,
}: {
  title: string;
  children: (headingId: string) => React.ReactNode;
  aside?: React.ReactNode;
}): React.ReactElement {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-t border-line py-5 first:border-t-0 first:pt-0 dark:border-night-line">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 id={id} className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink dark:text-snow">
          {title}
        </h3>
        {aside}
      </div>
      {children(id)}
    </section>
  );
}

/** Compass grid laid out like the rose: NO N NE / O · E / SO S SE. */
const COMPASS_LAYOUT: (ParsedDirection['code'] | null)[] = ['NO', 'N', 'NE', 'O', null, 'E', 'SO', 'S', 'SE'];

function Compass({
  selected,
  counts,
  onToggle,
}: {
  selected: ParsedDirection['code'][];
  counts: Record<string, number>;
  onToggle: (code: ParsedDirection['code']) => void;
}): React.ReactElement {
  return (
    <div className="grid w-fit grid-cols-3 gap-1.5" role="group" aria-label="Direction de départ">
      {COMPASS_LAYOUT.map((code, i) => {
        if (!code) {
          return (
            <span
              key={`centre-${i}`}
              aria-hidden="true"
              className="flex size-14 items-center justify-center rounded-full border border-dashed border-line text-micro font-narrow font-bold uppercase tracking-[0.1em] text-ink-3 dark:border-night-line dark:text-snow-3"
            >
              Cap
            </span>
          );
        }
        const count = counts[code] ?? 0;
        const active = selected.includes(code);
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            disabled={!active && count === 0}
            onClick={() => onToggle(code)}
            title={directionLabel(code)}
            className={cn(
              'flex size-14 flex-col items-center justify-center gap-0.5 rounded-sm border font-narrow transition-colors duration-150',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              'disabled:cursor-not-allowed disabled:opacity-40',
              active
                ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                : 'border-line bg-white text-ink hover:border-ink dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-snow-3'
            )}
          >
            <span className="flex items-center gap-1 text-xs font-bold">
              <BearingArrow bearing={BEARINGS[code]} className="size-3" />
              {code}
            </span>
            <span className={cn('text-legend tabular-nums', active ? 'opacity-80' : 'text-ink-3 dark:text-snow-3')}>{count}</span>
            {/* The name starts with what is printed (« NO 0 »), then says it in words (WCAG 2.5.3 label in name). */}
            <span className="sr-only">{` : ${directionLabel(code)}, ${count} parcours`}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Every filter of the catalogue, laid out as the legend of a map sheet. */
export default function TraceFilters({
  filters,
  counts,
  options,
  onChange,
  idPrefix,
  wind,
  missingCounts,
}: TraceFiltersProps): React.ReactElement {
  const [allStarts, setAllStarts] = useState(false);
  const toggle = (facet: FacetKey, value: string): void => onChange(toggleFacet(filters, facet, value));

  // Selected departures stay visible even when the list is folded.
  const startsShown = allStarts
    ? options.starts
    : options.starts.filter((o, i) => i < STARTS_SHOWN || filters.starts.includes(o.value));

  return (
    <div id={`${idPrefix}-filtres`}>
      {wind && wind.speed >= 8 && (
        <Section title="Vent du jour">
          {(headingId) => (
            <div role="group" aria-labelledby={headingId}>
              <FacetRow
                label="Retour vent dans le dos"
                hint={`Vent ${wind.cardinal} (${wind.speed} km/h)`}
                count={counts.windMatch}
                active={filters.windMatch}
                onToggle={() => onChange({ ...filters, windMatch: !filters.windMatch })}
              />
            </div>
          )}
        </Section>
      )}

      <Section title="Distance">
        {(headingId) => (
          <div role="group" aria-labelledby={headingId}>
            {DISTANCE_BANDS.map((b) => (
              <FacetRow
                key={b.id}
                label={b.label}
                count={counts.distance[b.id] ?? 0}
                active={filters.distance.includes(b.id)}
                onToggle={() => toggle('distance', b.id)}
              />
            ))}
          </div>
        )}
      </Section>

      <Section title="Dénivelé">
        {(headingId) => (
          <>
            <div role="group" aria-labelledby={headingId}>
              {CLIMB_BANDS.map((b) => (
                <FacetRow
                  key={b.id}
                  label={b.label}
                  hint={b.hint}
                  count={counts.climb[b.id] ?? 0}
                  active={filters.climb.includes(b.id)}
                  onToggle={() => toggle('climb', b.id)}
                />
              ))}
            </div>
            {missingCounts && missingCounts.climb > 0 && (
              <p className="mt-2 text-xs text-ink-3 dark:text-snow-3 tabular-nums">
                {missingCounts.climb} sans dénivelé renseigné
              </p>
            )}
          </>
        )}
      </Section>

      <Section title="Note et GPX">
        {(headingId) => (
          <div role="group" aria-labelledby={headingId}>
            <FacetRow
              label="4★ et plus"
              count={counts.minRating[4] ?? 0}
              active={filters.minRating === 4}
              onToggle={() =>
                onChange({ ...filters, minRating: filters.minRating === 4 ? null : 4 })
              }
            />
            <FacetRow
              label="5★ uniquement"
              count={counts.minRating[5] ?? 0}
              active={filters.minRating === 5}
              onToggle={() =>
                onChange({ ...filters, minRating: filters.minRating === 5 ? null : 5 })
              }
            />
            <FacetRow
              label="GPX téléchargeable"
              count={counts.gpxOnly}
              active={filters.gpxOnly}
              onToggle={() => onChange({ ...filters, gpxOnly: !filters.gpxOnly })}
            />
          </div>
        )}
      </Section>

      {options.starts.length > 0 && (
        <Section title="Départ">
          {(headingId) => (
            <>
              <div
                id={`${idPrefix}-departs`}
                role="group"
                aria-labelledby={headingId}
                className={allStarts ? 'max-h-56 overflow-y-auto pr-1 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] dark:[scrollbar-color:var(--color-night-line)_transparent]' : undefined}
              >
                {startsShown.map((o) => (
                  <FacetRow
                    key={o.value}
                    label={o.label}
                    count={counts.starts[o.value] ?? 0}
                    active={filters.starts.includes(o.value)}
                    onToggle={() => toggle('starts', o.value)}
                  />
                ))}
              </div>
              {options.starts.length > STARTS_SHOWN && (
                <button
                  type="button"
                  aria-expanded={allStarts}
                  aria-controls={`${idPrefix}-departs`}
                  onClick={() => setAllStarts((v) => !v)}
                  className="mt-1 min-h-11 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink underline decoration-line underline-offset-4 hover:decoration-ink dark:text-snow dark:decoration-night-line dark:hover:decoration-snow"
                >
                  {allStarts ? 'Afficher moins' : `Afficher les ${options.starts.length} départs`}
                </button>
              )}
            </>
          )}
        </Section>
      )}

      <Section title="Direction">
        {() => (
          <>
            <Compass selected={filters.directions} counts={counts.directions} onToggle={(c) => toggle('directions', c)} />
            {missingCounts && missingCounts.direction > 0 && (
              <p className="mt-2 text-xs text-ink-3 dark:text-snow-3 tabular-nums">
                {missingCounts.direction} sans direction renseignée
              </p>
            )}
          </>
        )}
      </Section>

      {options.surfaces.length > 0 && (
        <Section title="Revêtement">
          {(headingId) => (
            <div role="group" aria-labelledby={headingId}>
              {options.surfaces.map((o) => (
                <FacetRow
                  key={o.value}
                  label={o.label}
                  count={counts.surfaces[o.value] ?? 0}
                  active={filters.surfaces.includes(o.value)}
                  onToggle={() => toggle('surfaces', o.value)}
                />
              ))}
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
