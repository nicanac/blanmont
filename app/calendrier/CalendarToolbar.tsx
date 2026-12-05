'use client';

import type { ReactElement } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Squares2X2Icon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import FilterChips from '@/app/components/ui/FilterChips';
import { cn } from '../utils/cn';
import { MONTH_NAMES, type FilterType, type ViewMode } from './calendar-helpers';

/** Segmented controls of the toolbar (month, view): same look as the view switch of /traces. */
const segmentGroup =
  'inline-flex shrink-0 rounded-md border border-line bg-white p-0.5 dark:border-night-line dark:bg-night-2';
const segment =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-9 sm:min-w-9';
const segmentIdle =
  'text-ink-3 hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow';
const segmentOn = 'bg-ink text-white dark:bg-snow dark:text-night';

export interface FilterCounts {
  all: number;
  saturday: number;
  sunday: number;
  gpx: number;
}

/**
 * Toolbar of /calendrier: the month and its arrows, the season-wide search, the agenda / grid
 * switch, then the filter chips with their counts.
 */
export default function CalendarToolbar({
  year,
  month,
  onPrevMonth,
  onToday,
  onNextMonth,
  searchQuery,
  onSearchChange,
  viewMode,
  onViewModeChange,
  filterType,
  onFilterChange,
  filterCounts,
}: {
  year: number;
  month: number;
  onPrevMonth: () => void;
  onToday: () => void;
  onNextMonth: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  filterType: FilterType;
  onFilterChange: (filter: FilterType) => void;
  filterCounts: FilterCounts;
}): ReactElement {
  const isSearching = Boolean(searchQuery.trim());

  return (
    <div className="space-y-3 rounded-md border border-line bg-white p-3 sm:p-4 dark:border-night-line dark:bg-night-2">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* The title is wide enough for the longest month, so the arrows never move under the pointer. */}
        <div className="flex items-center justify-between gap-3 sm:justify-start sm:gap-4">
          <h2
            aria-live="polite"
            className="font-semiwide text-lg font-extrabold leading-tight tracking-tight text-ink sm:min-w-[13.5rem] sm:text-2xl dark:text-snow"
          >
            {MONTH_NAMES[month]}{' '}
            <span className="font-semibold tabular-nums text-ink-3 dark:text-snow-3">{year}</span>
          </h2>

          <div role="group" aria-label="Changer de mois" className={segmentGroup}>
            <button
              type="button"
              onClick={onPrevMonth}
              className={cn(segment, segmentIdle, 'px-0')}
              title="Mois précédent (touche ←)"
              aria-label="Mois précédent"
            >
              <ChevronLeftIcon className="size-4" aria-hidden="true" />
            </button>
            <button type="button" onClick={onToday} className={cn(segment, segmentIdle)} title="Revenir au mois en cours">
              <span className="sm:hidden" aria-hidden="true">
                Auj.
              </span>
              <span className="sr-only sm:not-sr-only">Aujourd&apos;hui</span>
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              className={cn(segment, segmentIdle, 'px-0')}
              title="Mois suivant (touche →)"
              aria-label="Mois suivant"
            >
              <ChevronRightIcon className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex items-stretch gap-2">
          {/* Searches the whole season, not only the month shown */}
          <div className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onSearchChange('');
              }}
              placeholder="Lieu, distance, mois…"
              aria-label="Rechercher une sortie sur toute la saison (lieu, distance ou mois)"
              autoComplete="off"
              enterKeyHint="search"
              className="h-full min-h-11 w-full rounded-md border border-line bg-white pl-9 pr-10 text-sm text-ink transition-colors duration-150 placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand sm:min-h-0 dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3 [&::-webkit-search-cancel-button]:hidden"
            />
            {isSearching && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
                aria-label="Effacer la recherche"
              >
                <XMarkIcon className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div role="group" aria-label="Affichage" className={segmentGroup}>
            <button
              type="button"
              onClick={() => onViewModeChange('agenda')}
              aria-pressed={viewMode === 'agenda' || isSearching}
              title="Liste chronologique des sorties"
              className={cn(segment, viewMode === 'agenda' || isSearching ? segmentOn : segmentIdle)}
            >
              <ListBulletIcon className="size-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Agenda</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              aria-pressed={viewMode === 'grid' && !isSearching}
              title="Grille du mois"
              className={cn(segment, viewMode === 'grid' && !isSearching ? segmentOn : segmentIdle)}
            >
              <Squares2X2Icon className="size-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Grille</span>
            </button>
          </div>
        </div>
      </div>

      {/* Same filter row as the back-office: the selected chip is ink, the counts follow the month or the search. */}
      <div className="border-t border-line pt-3 dark:border-night-line">
        <FilterChips<FilterType>
          label="Filtrer les sorties"
          // Two even rows of two on a phone instead of three chips and an orphan.
          className="grid grid-cols-2 sm:flex [&>button]:justify-center sm:[&>button]:justify-start"
          value={filterType}
          onChange={onFilterChange}
          options={[
            { value: 'all', label: 'Toutes', count: filterCounts.all },
            { value: 'saturday', label: 'Samedi', count: filterCounts.saturday },
            { value: 'sunday', label: 'Dimanche', count: filterCounts.sunday },
            { value: 'gpx', label: 'Avec GPX', count: filterCounts.gpx },
          ]}
        />
      </div>
    </div>
  );
}
