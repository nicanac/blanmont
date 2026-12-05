import React from 'react';
import {
  AdjustmentsHorizontalIcon,
  ArrowsUpDownIcon,
  CalendarDaysIcon,
  MagnifyingGlassIcon,
  TagIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { FacetHeading, ThemeChips } from './FilterChips';
import { SeasonHistogram } from './SeasonHistogram';
import type { SortKey, YearFilter } from './gallery-filters';

/** What the season and theme chips need, shared by the toolbar and the phone drawer. */
export interface FacetProps {
  years: number[];
  yearCounts: Map<number, number>;
  categoryCounts: Record<string, number>;
  total: number;
  selectedYear: YearFilter;
  selectedCategory: string;
  onSelectYear: (year: YearFilter) => void;
  onSelectCategory: (category: string) => void;
}

interface GalleryFilterBarProps {
  facets: FacetProps;
  searchRef: React.RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearSearch: () => void;
  sortBy: SortKey;
  onSortChange: (e: { target: { value: string } }) => void;
  /** Season and theme filters set (search excluded): the badge on the phone « Filtres » button. */
  facetCount: number;
  onOpenDrawer: () => void;
  filtersActive: boolean;
  onResetFilters: () => void;
}

/**
 * Search & filter table (Tableau de repérage): search and sort, the season histogram and theme chips
 * (tablet and desktop; the phone gets a « Filtres » button that opens the drawer) and the bar
 * of active filters.
 */
export default function GalleryFilterBar({
  facets,
  searchRef,
  searchQuery,
  onSearchChange,
  onClearSearch,
  sortBy,
  onSortChange,
  facetCount,
  onOpenDrawer,
  filtersActive,
  onResetFilters,
}: GalleryFilterBarProps): React.ReactElement {
  const { selectedYear, selectedCategory, onSelectYear, onSelectCategory } = facets;
  return (
    <section
      aria-label="Filtres et recherche des archives"
      className="rounded-sm border border-line bg-white dark:border-night-line dark:bg-night-2 p-4 sm:p-6 flex flex-col gap-4 sm:gap-5 shadow-2xs"
    >
      {/* Row 1: Search & Sort (+ the phone « Filtres » button) */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 w-full">
        <div className="relative flex-1 w-full">
          <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-ink-3 dark:text-snow-3 pointer-events-none" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={onSearchChange}
            onKeyDown={(e) => e.key === 'Escape' && searchQuery && (e.preventDefault(), onClearSearch())}
            placeholder="Rechercher une sortie, un lieu…"
            aria-label="Rechercher dans les chroniques (sortie, col, lieu, mot-clé)"
            aria-keyshortcuts="/"
            className="w-full pl-10 pr-10 py-2.5 min-h-[44px] rounded-sm bg-paper dark:bg-night-3 border border-line dark:border-night-line font-sans text-base sm:text-sm text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand transition-colors [&::-webkit-search-cancel-button]:appearance-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={onClearSearch}
              aria-label="Effacer la recherche"
              className="absolute right-0 top-1/2 -translate-y-1/2 p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow transition-colors cursor-pointer"
            >
              <XMarkIcon className="size-4" aria-hidden="true" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-xs border border-line bg-white px-1.5 py-0.5 font-narrow text-micro font-bold text-ink-3 md:block dark:border-night-line dark:bg-night-2 dark:text-snow-3"
            >
              /
            </kbd>
          )}
        </div>

        <div className="flex items-stretch gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={onOpenDrawer}
            className="md:hidden shrink-0"
            aria-haspopup="dialog"
          >
            <AdjustmentsHorizontalIcon className="size-4" aria-hidden="true" />
            Filtres
            {facetCount > 0 && (
              <>
                <span aria-hidden="true" className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-legend leading-5 tabular-nums text-white">
                  {facetCount}
                </span>
                <span className="sr-only">{` (${facetCount} ${facetCount > 1 ? 'actifs' : 'actif'})`}</span>
              </>
            )}
          </Button>

          <div className="relative flex flex-1 min-w-0 items-center gap-2 pl-3 bg-paper dark:bg-night-3 border border-line dark:border-night-line rounded-sm min-h-[44px] sm:flex-none">
            <ArrowsUpDownIcon className="size-4 text-ink-3 dark:text-snow-3 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3 shrink-0" aria-hidden="true">
              Trier :
            </span>
            <Select
              value={sortBy}
              onChange={onSortChange}
              aria-label="Trier les albums"
              className="min-w-0 flex-1 self-stretch pr-3 font-narrow text-xs font-bold uppercase tracking-[0.04em] bg-transparent text-ink dark:text-snow focus:outline-hidden cursor-pointer truncate"
            >
              <option value="recent" className="bg-paper dark:bg-night-2 text-ink dark:text-snow">Plus récents</option>
              <option value="oldest" className="bg-paper dark:bg-night-2 text-ink dark:text-snow">Plus anciens</option>
              <option value="photos" className="bg-paper dark:bg-night-2 text-ink dark:text-snow">Plus de clichés</option>
            </Select>
          </div>
        </div>
      </div>

      {/* Row 2: Seasons as a histogram that is the filter (tablet and desktop; phone = drawer chips) */}
      <div className="hidden md:block pt-4 border-t border-line dark:border-night-line space-y-2.5">
        <FacetHeading icon={CalendarDaysIcon} label="Saison :" />
        <SeasonHistogram
          years={facets.years}
          yearCounts={facets.yearCounts}
          total={facets.total}
          selected={selectedYear}
          onSelect={onSelectYear}
        />
      </div>

      {/* Row 3: Categories (tablet and desktop; phone = drawer) */}
      <div className="hidden md:block pt-4 border-t border-line dark:border-night-line space-y-2.5">
        <FacetHeading icon={TagIcon} label="Thème :" />
        <ThemeChips layout="row" categoryCounts={facets.categoryCounts} selected={selectedCategory} onSelect={onSelectCategory} />
      </div>

      {/* Active Filters Pill Bar */}
      {filtersActive && (
        <div className="pt-4 border-t border-line dark:border-night-line flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden sm:inline font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
              Filtres actifs :
            </span>

            {selectedYear !== 'all' && (
              <span className="stamp-in inline-flex items-center gap-1.5 rounded-sm border border-brand/25 bg-brand-tint px-2.5 py-1 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-brand dark:border-brand/40 dark:bg-brand/15 dark:text-brand-soft">
                <span>Saison {selectedYear}</span>
                <button type="button" onClick={() => onSelectYear('all')} className="cursor-pointer p-0.5 hover:text-brand-strong dark:hover:text-white" aria-label="Retirer le filtre de saison">
                  <XMarkIcon className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            )}
            {selectedCategory !== 'all' && (
              <span className="stamp-in inline-flex items-center gap-1.5 rounded-sm border border-line bg-paper-2 px-2.5 py-1 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink dark:border-night-line dark:bg-night-3 dark:text-snow">
                <span>{selectedCategory}</span>
                <button type="button" onClick={() => onSelectCategory('all')} className="cursor-pointer p-0.5 hover:text-brand" aria-label="Retirer le filtre de thème">
                  <XMarkIcon className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            )}
            {searchQuery && (
              <span className="stamp-in inline-flex items-center gap-1.5 rounded-sm border border-line bg-paper-2 px-2.5 py-1 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink dark:border-night-line dark:bg-night-3 dark:text-snow">
                <span>&ldquo;{searchQuery}&rdquo;</span>
                <button type="button" onClick={onClearSearch} className="cursor-pointer p-0.5 hover:text-brand" aria-label="Effacer la recherche">
                  <XMarkIcon className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex min-h-[44px] cursor-pointer items-center font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand hover:text-brand-strong hover:underline dark:text-brand-soft"
          >
            <span className="sm:hidden">Tout effacer</span>
            <span className="hidden sm:inline">Réinitialiser tous les filtres</span>
          </button>
        </div>
      )}
    </section>
  );
}
