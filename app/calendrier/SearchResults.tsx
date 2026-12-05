'use client';

import type { ReactElement } from 'react';
import { CalendarDaysIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { CalendarEvent } from '../types';
import { buttonVariants } from '@/app/components/ui/Button';

export interface SearchGroup {
  monthKey: string;
  monthLabel: string;
  events: CalendarEvent[];
}

/**
 * Season-wide search results of /calendrier: the count, then the rides grouped by month with
 * one « Voir le mois » per month, or an empty state.
 */
export default function SearchResults({
  searchQuery,
  resultCount,
  groups,
  onClear,
  onJumpToMonth,
  renderRide,
}: {
  searchQuery: string;
  resultCount: number;
  groups: SearchGroup[];
  onClear: () => void;
  onJumpToMonth: (isoDate: string) => void;
  renderRide: (event: CalendarEvent) => ReactElement;
}): ReactElement {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md border border-line bg-white py-1 pl-4 pr-2 dark:border-night-line dark:bg-night-2">
        <p aria-live="polite" className="py-2 text-sm text-ink-2 dark:text-snow-2">
          <strong className="font-semibold tabular-nums text-ink dark:text-snow">
            {resultCount} résultat{resultCount !== 1 ? 's' : ''}
          </strong>{' '}
          pour « <span className="font-semibold text-ink dark:text-snow">{searchQuery}</span> » sur toute la saison
        </p>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md px-2 text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink sm:min-h-9 dark:text-snow dark:decoration-night-line dark:hover:decoration-snow"
        >
          Effacer la recherche
        </button>
      </div>

      {groups.length > 0 ? (
        <div className="space-y-8">
          {groups.map((grp) => (
            <div key={grp.monthKey} className="space-y-3">
              <div className="flex items-center justify-between border-b border-line dark:border-night-line pb-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink dark:text-white flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-brand" />
                  <span>{grp.monthLabel}</span>
                </h3>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 tabular-nums">
                    {grp.events.length} {grp.events.length === 1 ? 'sortie' : 'sorties'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToMonth(grp.events[0].isoDate)}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink sm:min-h-8 dark:text-snow dark:decoration-night-line dark:hover:decoration-snow"
                  >
                    Voir le mois{' '}
                    <span className="sr-only">de {grp.monthLabel}</span>
                  </button>
                </div>
              </div>

              <ul className="space-y-3" role="list">
                {grp.events.map((event) => renderRide(event))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 p-10 sm:p-12 text-center space-y-3">
          <CalendarDaysIcon className="mx-auto h-10 w-10 text-ink-3 dark:text-snow-3" />
          <h3 className="text-base font-bold text-ink dark:text-white">
            Aucune sortie ne correspond à votre recherche
          </h3>
          <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3 max-w-md mx-auto leading-relaxed">
            Aucune sortie ne correspond à « <strong className="text-ink dark:text-white font-semibold">{searchQuery}</strong> » sur l&apos;ensemble de la saison 2026. Essayez de chercher un nom de commune (ex : Villers, Namur, Wavre), une distance en km, ou vérifiez l&apos;orthographe.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onClear}
              className={buttonVariants()}
            >
              <XMarkIcon className="h-4 w-4" />
              <span>Effacer la recherche</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
