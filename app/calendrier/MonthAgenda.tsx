'use client';

import type { ReactElement } from 'react';
import { CalendarDaysIcon } from '@heroicons/react/24/outline';
import type { CalendarEvent } from '../types';
import { buttonVariants } from '@/app/components/ui/Button';
import { MONTH_NAMES, type FilterType } from './calendar-helpers';

/** Agenda of the month shown: the rides in agenda order, or an empty state with a way out. */
export default function MonthAgenda({
  year,
  month,
  monthEvents,
  filterType,
  onShowAll,
  onToday,
  renderRide,
}: {
  year: number;
  month: number;
  monthEvents: CalendarEvent[];
  filterType: FilterType;
  onShowAll: () => void;
  onToday: () => void;
  renderRide: (event: CalendarEvent) => ReactElement;
}): ReactElement {
  return (
    <div>
      {monthEvents.length > 0 ? (
        <ul className="space-y-3" role="list">
          {monthEvents.map((event) => renderRide(event))}
        </ul>
      ) : (
        <div className="rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 p-10 sm:p-12 text-center space-y-3">
          <CalendarDaysIcon className="mx-auto h-10 w-10 text-ink-3 dark:text-snow-3" />
          <h3 className="text-base font-bold text-ink dark:text-white">
            {filterType !== 'all' ? 'Aucune sortie pour ce filtre' : 'Aucune sortie programmée ce mois-ci'}
          </h3>
          <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3 max-w-md mx-auto leading-relaxed">
            {filterType !== 'all'
              ? `Aucune sortie ne correspond au filtre sélectionné pour ${MONTH_NAMES[month]} ${year}. Réinitialisez les filtres pour consulter l'ensemble des rendez-vous.`
              : `Aucun rassemblement n'est encore inscrit au calendrier officiel pour ${MONTH_NAMES[month]} ${year}.`}
          </p>
          {filterType !== 'all' ? (
            <div className="pt-2">
              <button
                type="button"
                onClick={onShowAll}
                className={buttonVariants({ variant: 'outline' })}
              >
                Afficher toutes les sorties de {MONTH_NAMES[month]} {year}
              </button>
            </div>
          ) : (
            <div className="pt-2">
              <button
                type="button"
                onClick={onToday}
                className={buttonVariants({ variant: 'outline' })}
              >
                Revenir au mois en cours
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
