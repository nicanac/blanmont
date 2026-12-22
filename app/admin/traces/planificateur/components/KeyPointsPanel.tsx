'use client';

import { useId, useState } from 'react';
import { ArrowPathIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Button } from '@/app/components/ui/Button';
import { fieldClass } from '@/app/components/ui/Field';
import { KeyPointIcon } from '@/app/features/planner/components/KeyPointIcon';
import {
  KEY_POINT_KINDS,
  KEY_POINT_META,
  KEY_POINT_NAME_MAX,
  MAX_KEY_POINTS,
  type KeyPointKind,
  type PlacedKeyPoint,
} from '@/app/features/planner/lib/key-points';
import type { StopSuggestion } from '@/app/features/planner/lib/stops';
import { cn } from '@/app/utils/cn';
import { formatNumber } from '@/app/utils/format';
import AdminSection from '../../../components/AdminSection';
import { adminEyebrowClass, adminLedgerClass, adminTextLinkClass } from '../../../components/admin-ui';

export type SuggestionFilter = 'choix' | StopSuggestion['kind'];

const FILTERS: { id: SuggestionFilter; label: string }[] = [
  { id: 'choix', label: 'Notre choix' },
  { id: 'eau', label: 'Eau' },
  { id: 'ravito', label: 'Ravito' },
  { id: 'cafe', label: 'Café' },
];

/** The proposals a filter shows: the short list of the ride, or every place of one kind. */
export function filterSuggestions(all: readonly StopSuggestion[], filter: SuggestionFilter): StopSuggestion[] {
  return all.filter((s) => (filter === 'choix' ? s.picked : s.kind === filter));
}

/** « Km 42 · vers 10 h 40 · à 120 m ». */
export function whereLine(p: { atM: number; offM: number }, hourAt: (atM: number) => string): string {
  const off = Math.round(p.offM / 10) * 10;
  return `Km ${formatNumber(Math.round(p.atM / 1000))} · vers ${hourAt(p.atM)}${off >= 50 ? ` · à ${formatNumber(off)} m du tracé` : ''}`;
}

/** Whether a proposed stop is open when the group rides by; nothing to say about a tap. */
export function OpenMark({ stop }: { stop: StopSuggestion }): React.ReactElement | null {
  if (stop.open === null) return stop.kind === 'eau' ? null : <span className="text-ink-3 dark:text-snow-3">Horaires inconnus</span>;
  return stop.open ? (
    <span className="font-semibold text-vert-strong dark:text-vert">Ouvert à cette heure</span>
  ) : (
    <span className="font-semibold text-brand-strong dark:text-brand-soft">Fermé à cette heure</span>
  );
}

export interface KeyPointsPanelProps {
  points: PlacedKeyPoint[];
  /** Hour the group reaches a place, « 10 h 40 ». */
  hourAt: (atM: number) => string;
  /** Kind being placed by the next click on the map. */
  placing: KeyPointKind | null;
  onPlacing: (kind: KeyPointKind | null) => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
  /** Proposals not yet on the route. */
  suggestions: StopSuggestion[];
  filter: SuggestionFilter;
  onFilter: (filter: SuggestionFilter) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onAccept: (stops: StopSuggestion[]) => void;
}

/** Stops of the planned route (water, food, coffee) and those OpenStreetMap proposes along it. */
export default function KeyPointsPanel({
  points,
  hourAt,
  placing,
  onPlacing,
  onRename,
  onRemove,
  suggestions,
  filter,
  onFilter,
  loading,
  error,
  onRetry,
  onAccept,
}: KeyPointsPanelProps): React.ReactElement {
  const titleId = useId();
  const [renaming, setRenaming] = useState<string | null>(null);
  const shown = filterSuggestions(suggestions, filter);
  const full = points.length >= MAX_KEY_POINTS;
  const chip = (active: boolean): string =>
    cn(
      'inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand disabled:opacity-50',
      active
        ? 'border-ink bg-ink text-paper dark:border-snow dark:bg-snow dark:text-night'
        : 'border-line bg-white text-ink-2 hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:text-snow'
    );

  return (
    <AdminSection
      title="Arrêts et points clés"
      id="planner-stops"
      aside={points.length ? <span className="text-xs tabular-nums text-ink-3 dark:text-snow-3">{formatNumber(points.length)} sur le parcours</span> : null}
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Placer un point clé sur la carte">
        {KEY_POINT_KINDS.map((kind) => (
          <button key={kind} type="button" aria-pressed={placing === kind} disabled={full} onClick={() => onPlacing(placing === kind ? null : kind)} className={chip(placing === kind)}>
            <PlusIcon className="size-3.5" aria-hidden="true" />
            {KEY_POINT_META[kind].label}
          </button>
        ))}
      </div>
      <p role="status" className="mt-2 text-xs text-ink-3 dark:text-snow-3">
        {full
          ? `${MAX_KEY_POINTS} points clés au plus.`
          : placing
            ? `Cliquez la carte à l’endroit voulu (${KEY_POINT_META[placing].label.toLowerCase()}).`
            : 'Choisissez un type, puis cliquez la carte. Ou reprenez un arrêt proposé.'}
      </p>

      {points.length ? (
        <ol className={cn(adminLedgerClass, 'mt-3 border-y border-line dark:border-night-line')} aria-label="Points clés du parcours">
          {points.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2">
              <KeyPointIcon kind={p.kind} />
              <div className="min-w-0 flex-1">
                {renaming === p.id ? (
                  <input
                    autoFocus
                    aria-label={`Nom du point clé (${KEY_POINT_META[p.kind].label})`}
                    defaultValue={p.name}
                    maxLength={KEY_POINT_NAME_MAX}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      if (name) onRename(p.id, name);
                      setRenaming(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') setRenaming(null);
                    }}
                    className={cn(fieldClass, 'min-h-9 py-1')}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setRenaming(p.id)}
                    title="Renommer"
                    className="block max-w-full truncate rounded-sm text-left text-sm font-semibold text-ink underline decoration-line decoration-dotted underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-brand dark:text-snow dark:decoration-night-line dark:hover:decoration-snow"
                  >
                    {p.name}
                    <span className="sr-only"> : renommer</span>
                  </button>
                )}
                <p className="text-xs tabular-nums text-ink-3 dark:text-snow-3">{whereLine(p, hourAt)}</p>
              </div>
              <Button variant="admin-secondary" size="icon" aria-label={`Retirer ${p.name}`} title="Retirer" onClick={() => onRemove(p.id)}>
                <TrashIcon className="size-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="mt-5 border-t border-line pt-4 dark:border-night-line" aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={titleId} className={adminEyebrowClass}>
            Proposés le long du tracé
          </h3>
          {filter === 'choix' && shown.length > 1 && !full ? (
            <button type="button" className={adminTextLinkClass} onClick={() => onAccept(shown)}>
              Tout ajouter
            </button>
          ) : null}
        </div>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Arrêts proposés à afficher">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => onFilter(f.id)} className={chip(filter === f.id)}>
              {f.label}
              <span className="tabular-nums opacity-70">{formatNumber(filterSuggestions(suggestions, f.id).length)}</span>
            </button>
          ))}
        </div>

        {error ? (
          <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-ambre/40 bg-paper-2 px-3 py-2 text-sm text-ink dark:bg-night dark:text-snow">
            {error}
            <Button variant="admin-secondary" size="sm" leftIcon={ArrowPathIcon} onClick={onRetry}>
              Réessayer
            </Button>
          </div>
        ) : null}
        {loading ? (
          <p role="status" className="mt-3 text-sm text-ink-3 dark:text-snow-3">
            Recherche des arrêts le long du tracé…
          </p>
        ) : null}
        {!loading && !error && !shown.length ? (
          <p className="mt-3 text-sm text-ink-3 dark:text-snow-3">
            {filter === 'choix' && suggestions.length
              ? `Rien ${points.length ? 'de plus ' : ''}à retenir pour cette distance et cette heure. Parcourez les autres listes.`
              : 'Aucun lieu connu à moins de 350 m du tracé.'}
          </p>
        ) : null}

        {shown.length ? (
          // Scrolls on its own: a town centre alone can hold fifty cafés.
          <div className="mt-3 max-h-80 overflow-y-auto border-y border-line dark:border-night-line" role="region" aria-labelledby={titleId} tabIndex={0}>
            <ul className={adminLedgerClass}>
              {shown.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2 pr-1">
                  <KeyPointIcon kind={s.kind} proposed />
                  <div className="min-w-0 flex-1 text-xs tabular-nums text-ink-3 dark:text-snow-3">
                    <p className="truncate text-sm font-semibold text-ink dark:text-snow">{s.name}</p>
                    <p>{whereLine(s, hourAt)}</p>
                    <p>
                      {s.type !== s.name ? `${s.type} ` : ''}
                      <OpenMark stop={s} />
                    </p>
                  </div>
                  <Button variant="admin-secondary" size="sm" disabled={full} aria-label={`Ajouter ${s.name}`} onClick={() => onAccept([s])}>
                    Ajouter
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {suggestions.length ? (
          <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">Lieux et horaires : OpenStreetMap. Vérifiez avant une sortie, surtout un jour férié.</p>
        ) : null}
      </div>
    </AdminSection>
  );
}
