'use client';

import { useState, type ReactElement } from 'react';
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Squares2X2Icon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  ActiveFilterTag,
  FacetChip,
  FacetHeading,
  FilterDrawerButton,
  FilterDrawerShell,
} from '@/app/components/ui/FacetFilter';
import { pluralize } from '@/app/utils/format';
import { cn } from '../utils/cn';
import { MONTH_NAMES, type FilterType, type ViewMode } from './calendar-helpers';

/** Segmented controls of the toolbar (month, view): same look as the view switch of /traces. */
const segmentGroup =
  'inline-flex shrink-0 rounded-sm border border-line bg-white p-0.5 dark:border-night-line dark:bg-night-2';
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

const FILTER_LABELS: Record<FilterType, string> = {
  all: 'Toutes',
  saturday: 'Samedi',
  sunday: 'Dimanche',
  gpx: 'Avec GPX',
};

const FILTER_ORDER: readonly FilterType[] = ['all', 'saturday', 'sunday', 'gpx'];

/**
 * Toolbar of /calendrier: month navigation, season-wide search, agenda / grid switch, and
 * gallery-style filters (phone « Filtres » drawer, tablet/desktop facet chips with counts,
 * and active filter strip).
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isSearching = Boolean(searchQuery.trim());
  const activeFacetCount = filterType === 'all' ? 0 : 1;
  const activeResultCount = filterCounts[filterType];
  const resultLabel =
    activeResultCount === 0 ? 'Aucune sortie' : `Voir ${pluralize(activeResultCount, 'sortie')}`;

  return (
    <>
      <section
        aria-label="Filtres et navigation du calendrier"
        className="space-y-3 rounded-sm border border-line bg-white p-4 shadow-2xs sm:space-y-4 sm:p-5 dark:border-night-line dark:bg-night-2"
      >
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
              <button
                type="button"
                onClick={onToday}
                className={cn(segment, segmentIdle)}
                title="Revenir au mois en cours"
              >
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

          <div className="flex flex-col gap-2 md:flex-row md:items-stretch">
            {/* Searches the whole season, not only the month shown */}
            <div className="relative min-w-0 flex-1 lg:w-72 lg:flex-none">
              <MagnifyingGlassIcon
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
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
                className="min-h-[44px] w-full rounded-sm border border-line bg-paper py-2 pl-10 pr-10 text-base text-ink transition-colors duration-150 placeholder:text-ink-3 focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm md:h-full dark:border-night-line dark:bg-night-3 dark:text-snow dark:placeholder:text-snow-3 [&::-webkit-search-cancel-button]:hidden"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
                  aria-label="Effacer la recherche"
                >
                  <XMarkIcon className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-stretch justify-between gap-2 shrink-0">
              <FilterDrawerButton count={activeFacetCount} onClick={() => setDrawerOpen(true)} />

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
        </div>

        {/* Tablet & desktop filter chips matching /galerie; phones use the « Filtres » drawer above. */}
        <div className="hidden space-y-2.5 border-t border-line pt-4 md:block dark:border-night-line">
          <FacetHeading icon={CalendarDaysIcon} label="Sorties :" />
          <div role="group" aria-label="Filtrer les sorties" className="flex flex-wrap items-center gap-2">
            {FILTER_ORDER.map((type) => (
              <FacetChip
                key={type}
                label={FILTER_LABELS[type]}
                count={filterCounts[type]}
                selected={filterType === type}
                onClick={() => onFilterChange(type)}
              />
            ))}
          </div>
        </div>

        {/* Active filter bar: lets phone users see and clear the drawer filter in one tap. */}
        {activeFacetCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs dark:border-night-line">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hidden font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 sm:inline dark:text-snow-3">
                Filtre actif :
              </span>
              <ActiveFilterTag
                label={FILTER_LABELS[filterType]}
                onRemove={() => onFilterChange('all')}
                removeLabel="Retirer le filtre de sorties"
              />
            </div>
            <button
              type="button"
              onClick={() => onFilterChange('all')}
              className="inline-flex min-h-[44px] cursor-pointer items-center font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand hover:text-brand-strong hover:underline dark:text-brand-soft"
            >
              Tout effacer
            </button>
          </div>
        )}
      </section>

      <FilterDrawerShell
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        activeCount={activeFacetCount}
        resultLabel={resultLabel}
        onClear={() => onFilterChange('all')}
      >
        <div className="space-y-3">
          <FacetHeading icon={CalendarDaysIcon} label="Type de sortie" />
          <div role="group" aria-label="Type de sortie" className="flex flex-wrap items-center gap-2">
            {FILTER_ORDER.map((type) => (
              <FacetChip
                key={type}
                label={FILTER_LABELS[type]}
                count={filterCounts[type]}
                selected={filterType === type}
                onClick={() => onFilterChange(type)}
              />
            ))}
          </div>
        </div>
      </FilterDrawerShell>
    </>
  );
}
