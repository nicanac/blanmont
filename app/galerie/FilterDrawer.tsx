import React from 'react';
import { CalendarDaysIcon, TagIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { Button } from '../components/ui/Button';
import { FacetHeading, SeasonChips, ThemeChips } from './FilterChips';
import type { FacetProps } from './GalleryFilterBar';
import { albumsLabel } from './gallery-filters';

/** Season and theme filters on a phone: a drawer from the right, with every chip visible. */
export default function FilterDrawer({
  open,
  onOpenChange,
  facets,
  facetCount,
  resultCount,
  onClearFacets,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  facets: FacetProps;
  facetCount: number;
  /** Albums the current filters keep, for the « Voir n albums » button. */
  resultCount: number;
  /** Clears the season and the theme (the search stays). */
  onClearFacets: () => void;
}): React.ReactElement {
  return (
    <Dialog open={open} onClose={onOpenChange} className="relative z-50 md:hidden">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-ink/40 transition-opacity duration-300 ease-out data-closed:opacity-0 motion-reduce:transition-none"
      />
      <div className="fixed inset-0 flex justify-end">
        <DialogPanel
          transition
          className="flex h-full w-full max-w-sm flex-col border-l border-line bg-paper shadow-xl transition-transform duration-300 ease-(--ease-plot) data-closed:translate-x-full motion-reduce:transition-none dark:border-night-line dark:bg-night"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3 dark:border-night-line">
            <DialogTitle className="font-semiwide text-lg font-extrabold uppercase text-ink dark:text-snow">Filtres</DialogTitle>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Fermer les filtres"
              className="-mr-2 flex size-11 items-center justify-center rounded-sm text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
            >
              <XMarkIcon className="size-6" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 space-y-6">
            <div className="space-y-3">
              <FacetHeading icon={CalendarDaysIcon} label="Saison" />
              <SeasonChips
                layout="wrap"
                years={facets.years}
                yearCounts={facets.yearCounts}
                total={facets.total}
                selected={facets.selectedYear}
                onSelect={facets.onSelectYear}
              />
            </div>
            <div className="pt-5 border-t border-line dark:border-night-line space-y-3">
              <FacetHeading icon={TagIcon} label="Thème" />
              <ThemeChips
                layout="wrap"
                categoryCounts={facets.categoryCounts}
                selected={facets.selectedCategory}
                onSelect={facets.onSelectCategory}
              />
            </div>
          </div>
          <div className="flex items-center gap-3 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-night-line">
            <Button type="button" variant="ghost" onClick={onClearFacets} disabled={facetCount === 0}>
              Effacer
            </Button>
            <Button type="button" className="flex-1" onClick={() => onOpenChange(false)}>
              {resultCount === 0 ? 'Aucun album' : `Voir ${albumsLabel(resultCount)}`}
            </Button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
