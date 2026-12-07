'use client';

import React, { useEffect, useId, useRef } from 'react';
import { CheckCircleIcon, MagnifyingGlassIcon, TagIcon, XMarkIcon } from '@heroicons/react/24/outline';
import {
  ActiveFilterTag,
  FacetChip,
  FacetHeading,
  FilterDrawerButton,
  FilterDrawerShell,
} from '@/app/components/ui/FacetFilter';
import { pluralize } from '@/app/utils/format';

export interface CategoryOption {
  value: string;
  count: number;
  tone?: 'ink' | 'brand';
}

interface EquipmentFilterBarProps {
  categories: CategoryOption[];
  selectedCategory: string;
  allValue: string;
  onSelectCategory: (category: string) => void;
  onlyOrderable: boolean;
  onOnlyOrderableChange: (checked: boolean) => void;
  orderableCount: number;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  visibleCount: number;
  totalCount: number;
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
  onClearFacets: () => void;
  onResetAll: () => void;
}

/**
 * Catalogue search & filter table matching /galerie: search + « Filtres » drawer on phones,
 * gallery-style facet chips with counts on tablet/desktop, and removable active-filter tags.
 */
export default function EquipmentFilterBar({
  categories,
  selectedCategory,
  allValue,
  onSelectCategory,
  onlyOrderable,
  onOnlyOrderableChange,
  orderableCount,
  searchQuery,
  onSearchChange,
  visibleCount,
  totalCount,
  drawerOpen,
  onDrawerOpenChange,
  onClearFacets,
  onResetAll,
}: EquipmentFilterBarProps): React.ReactElement {
  const searchRef = useRef<HTMLInputElement>(null);
  const desktopOrderableId = useId();
  const drawerOrderableId = useId();

  const facetCount = (selectedCategory !== allValue ? 1 : 0) + (onlyOrderable ? 1 : 0);
  const filtersActive = facetCount > 0 || searchQuery.trim() !== '';

  // « / » focuses the search input when not already typing, matching /galerie.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"], dialog')) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const resultLabel = visibleCount === 0 ? 'Aucun article' : `Voir ${pluralize(visibleCount, 'article')}`;

  return (
    <>
      <section
        aria-label="Filtres et recherche du catalogue"
        className="flex flex-col gap-4 rounded-sm border border-line bg-white p-4 shadow-2xs sm:gap-5 sm:p-6 dark:border-night-line dark:bg-night-2"
      >
        {/* Row 1: Search (+ phone « Filtres » button) */}
        <div className="flex items-stretch gap-2">
          <div className="relative min-w-0 flex-1">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  onSearchChange('');
                }
              }}
              placeholder="Rechercher un article…"
              aria-label="Rechercher un article dans le catalogue"
              aria-keyshortcuts="/"
              className="min-h-[44px] w-full rounded-sm border border-line bg-paper py-2.5 pl-10 pr-10 font-sans text-base text-ink transition-colors placeholder:text-ink-3 focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand sm:text-sm dark:border-night-line dark:bg-night-3 dark:text-snow dark:placeholder:text-snow-3 [&::-webkit-search-cancel-button]:appearance-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Effacer la recherche"
                className="absolute right-0 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 cursor-pointer items-center justify-center p-2 text-ink-3 transition-colors hover:text-ink dark:text-snow-3 dark:hover:text-snow"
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

          <FilterDrawerButton count={facetCount} onClick={() => onDrawerOpenChange(true)} />
        </div>

        {/* Row 2: Categories (tablet and desktop; phone = drawer) */}
        <div className="hidden space-y-2.5 border-t border-line pt-4 md:block dark:border-night-line">
          <FacetHeading icon={TagIcon} label="Catégories :" />
          <div role="group" aria-label="Filtrer par catégorie" className="flex flex-wrap items-center gap-2">
            {categories.map((cat) => (
              <FacetChip
                key={cat.value}
                label={cat.value}
                count={cat.count}
                selected={selectedCategory === cat.value}
                tone={cat.tone}
                onClick={() => onSelectCategory(cat.value)}
              />
            ))}
          </div>
        </div>

        {/* Row 3: Orderable filter + count (tablet and desktop; phone = drawer) */}
        <div className="hidden flex-wrap items-center justify-between gap-3 border-t border-line pt-4 md:flex dark:border-night-line">
          <div className="flex min-h-[44px] items-center gap-2.5">
            <input
              id={desktopOrderableId}
              type="checkbox"
              checked={onlyOrderable}
              onChange={(e) => onOnlyOrderableChange(e.target.checked)}
              className="size-4 cursor-pointer accent-brand"
            />
            <label htmlFor={desktopOrderableId} className="cursor-pointer text-sm text-ink dark:text-snow">
              Seulement ce que je peux commander maintenant{' '}
              <span className="font-narrow text-xs font-bold tabular-nums text-ink-3 dark:text-snow-3">
                ({orderableCount})
              </span>
            </label>
          </div>
          <p role="status" className="font-narrow text-xs font-bold uppercase tracking-[0.06em] tabular-nums text-ink-3 dark:text-snow-3">
            {pluralize(visibleCount, 'article')}
            {visibleCount !== totalCount && ` sur ${totalCount}`}
          </p>
        </div>

        {/* Active Filters Pill Bar (all screens so phone users see and clear active drawer filters) */}
        {filtersActive && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs dark:border-night-line">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hidden font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 sm:inline dark:text-snow-3">
                Filtres actifs :
              </span>
              {selectedCategory !== allValue && (
                <ActiveFilterTag
                  label={selectedCategory}
                  tone={categories.find((c) => c.value === selectedCategory)?.tone === 'brand' ? 'brand' : 'paper'}
                  onRemove={() => onSelectCategory(allValue)}
                  removeLabel="Retirer le filtre de catégorie"
                />
              )}
              {onlyOrderable && (
                <ActiveFilterTag
                  label="Commandable maintenant"
                  onRemove={() => onOnlyOrderableChange(false)}
                  removeLabel="Retirer le filtre de disponibilité"
                />
              )}
              {searchQuery.trim() && (
                <ActiveFilterTag
                  label={`« ${searchQuery.trim()} »`}
                  onRemove={() => onSearchChange('')}
                  removeLabel="Effacer la recherche"
                />
              )}
            </div>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex min-h-[44px] cursor-pointer items-center font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand hover:text-brand-strong hover:underline dark:text-brand-soft"
            >
              <span className="sm:hidden">Tout effacer</span>
              <span className="hidden sm:inline">Réinitialiser tous les filtres</span>
            </button>
          </div>
        )}
      </section>

      {/* Phone results count directly under the bar, matching /galerie */}
      <p
        aria-live="polite"
        className="px-1 font-narrow text-xs uppercase tracking-[0.06em] text-ink-3 md:hidden dark:text-snow-3"
      >
        Affichage de{' '}
        <strong className="font-bold tabular-nums text-ink dark:text-snow">{visibleCount}</strong> sur{' '}
        <strong className="font-bold tabular-nums text-ink dark:text-snow">{totalCount}</strong>{' '}
        {totalCount > 1 ? 'articles' : 'article'}
      </p>

      {/* Slide-over drawer for phone filters */}
      <FilterDrawerShell
        open={drawerOpen}
        onOpenChange={onDrawerOpenChange}
        activeCount={facetCount}
        resultLabel={resultLabel}
        onClear={onClearFacets}
      >
        <div className="space-y-3">
          <FacetHeading icon={TagIcon} label="Catégories" />
          <div role="group" aria-label="Catégories" className="flex flex-wrap items-center gap-2">
            {categories.map((cat) => (
              <FacetChip
                key={cat.value}
                label={cat.value}
                count={cat.count}
                selected={selectedCategory === cat.value}
                tone={cat.tone}
                onClick={() => onSelectCategory(cat.value)}
              />
            ))}
          </div>
        </div>
        <div className="space-y-3 border-t border-line pt-5 dark:border-night-line">
          <FacetHeading icon={CheckCircleIcon} label="Disponibilité" />
          <div className="flex min-h-[44px] items-center gap-2.5">
            <input
              id={drawerOrderableId}
              type="checkbox"
              checked={onlyOrderable}
              onChange={(e) => onOnlyOrderableChange(e.target.checked)}
              className="size-4 cursor-pointer accent-brand"
            />
            <label htmlFor={drawerOrderableId} className="cursor-pointer text-sm text-ink dark:text-snow">
              Seulement ce que je peux commander maintenant{' '}
              <span className="font-narrow text-xs font-bold tabular-nums text-ink-3 dark:text-snow-3">
                ({orderableCount})
              </span>
            </label>
          </div>
        </div>
      </FilterDrawerShell>
    </>
  );
}
