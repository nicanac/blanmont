'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import {
  AdjustmentsHorizontalIcon,
  ArrowPathIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  ChevronDownIcon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  MapIcon,
  MapPinIcon,
  Squares2X2Icon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { SheetHeader } from '../../../components/carte/SheetHeader';
import EmptyState from '@/app/components/ui/EmptyState';
import { Button } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { formatNumber, formatRange } from '@/app/utils/format';
import {
  activeChips,
  activeFilterCount,
  buildEntries,
  catalogueSummary,
  DEFAULT_STATE,
  EMPTY_FILTERS,
  facetCounts,
  facetOptions,
  filterEntries,
  parseCatalogueParams,
  removeChip,
  serializeCatalogueParams,
  SORT_OPTIONS,
  sortEntries,
  type AnyCatalogueTrace,
  type CatalogueFilters,
  type CatalogueSort,
  type CatalogueState,
  type CatalogueView,
} from '../lib/catalogue';
import TraceCard from './TraceCard';
import { CATALOGUE_QUERY_KEY } from './BackToCatalogue';
import TraceFilters from './TraceFilters';
import TraceTable from './TraceTable';
import TraceScatter from './TraceScatter';

const TraceCatalogueMap = dynamic(() => import('./TraceCatalogueMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[460px] sm:h-[540px] w-full items-center justify-center rounded-md border border-line bg-paper-2 text-xs font-narrow font-bold uppercase tracking-wider text-ink-3 dark:border-night-line dark:bg-night-3 dark:text-snow-3">
      Chargement de la carte…
    </div>
  ),
});

export interface CatalogueWind {
  speed: number;
  direction: number;
  cardinal: string;
}

interface TraceListProps {
  initialTraces: AnyCatalogueTrace[];
  /** The catalogue read failed (not the same as an empty catalogue). */
  loadFailed?: boolean;
  /** Live wind telemetry at Blanmont, when available. */
  wind?: CatalogueWind | null;
}

const fieldLabel = 'mb-1.5 block font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';
const fieldBox =
  'h-11 w-full rounded-md border border-line bg-white text-sm text-ink transition-colors duration-150 placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3';

const VIEWS: { id: CatalogueView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'grille', label: 'Grille', icon: Squares2X2Icon },
  { id: 'liste', label: 'Liste', icon: ListBulletIcon },
  { id: 'nuage', label: 'Nuage', icon: ChartBarIcon },
  { id: 'carte', label: 'Carte', icon: MapPinIcon },
];

function plural(n: number, one: string, many: string): string {
  return `${formatNumber(n)} ${n > 1 ? many : one}`;
}

function syncCatalogueUrl(state: CatalogueState): void {
  const qs = serializeCatalogueParams(state).toString();
  try {
    // The route sheet's « Tous les parcours » link comes back to this view.
    window.sessionStorage.setItem(CATALOGUE_QUERY_KEY, qs);
  } catch {
    // Storage blocked (private mode): the link falls back to the plain catalogue.
  }
  const next = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
  if (next !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, '', next);
  }
}

/**
 * The route catalogue (/traces): search, legend-style filters with live counts, sort,
 * grid, table or map view. The state lives in the URL so a filtered view can be shared and
 * survives the round trip to a route sheet.
 */
export default function TraceList({
  initialTraces,
  loadFailed = false,
  wind = null,
}: TraceListProps): React.ReactElement {
  const [state, setState] = useState<CatalogueState>(DEFAULT_STATE);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const urlRead = useRef(false);
  const prevQuery = useRef('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => buildEntries(initialTraces), [initialTraces]);
  const summary = useMemo(() => catalogueSummary(entries), [entries]);
  const options = useMemo(() => facetOptions(entries), [entries]);
  const missingCounts = useMemo(
    () => ({
      climb: entries.filter((e) => e.climbBand === null).length,
      direction: entries.filter((e) => e.direction === null).length,
    }),
    [entries]
  );

  const { filters, sort, view } = state;
  const shown = useMemo(
    () => sortEntries(filterEntries(entries, filters, wind?.direction), sort),
    [entries, filters, sort, wind?.direction]
  );
  const counts = useMemo(
    () => facetCounts(entries, filters, wind?.direction),
    [entries, filters, wind?.direction]
  );
  const chips = useMemo(() => activeChips(filters, options), [filters, options]);
  const activeCount = activeFilterCount(filters);
  const facetCount = activeCount - (filters.query.trim() ? 1 : 0);

  // Restore the state from the URL once, after hydration (the page itself is static).
  useEffect(() => {
    const fromUrl = parseCatalogueParams(new URLSearchParams(window.location.search));
    prevQuery.current = fromUrl.filters.query;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs filters from the URL query on mount
    setState(fromUrl);
    urlRead.current = true;
  }, []);

  // Mirror state in the URL: debounce typing in the search box, flush discrete changes immediately.
  useEffect(() => {
    if (!urlRead.current) return;
    const queryChanged = filters.query !== prevQuery.current;
    prevQuery.current = filters.query;
    if (!queryChanged) {
      syncCatalogueUrl(state);
      return;
    }
    const timer = window.setTimeout(() => syncCatalogueUrl(state), 250);
    return () => window.clearTimeout(timer);
  }, [state, filters.query]);

  // '/' keyboard shortcut focuses search input.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const setFilters = (next: CatalogueFilters): void => setState((s) => ({ ...s, filters: next }));
  const clearFilters = (): void => setState((s) => ({ ...s, filters: EMPTY_FILTERS }));

  const filterPanel = (idPrefix: string): React.ReactElement => (
    <TraceFilters
      filters={filters}
      counts={counts}
      options={options}
      onChange={setFilters}
      idPrefix={idPrefix}
      wind={wind}
      missingCounts={missingCounts}
    />
  );

  const legend =
    summary.count > 0
      ? [
          { term: 'Au catalogue', value: plural(summary.count, 'parcours', 'parcours') },
          ...(summary.minKm !== null && summary.maxKm !== null
            ? [{ term: 'Distances', value: `${formatRange(summary.minKm, summary.maxKm)} km` }]
            : []),
          ...(summary.startCount > 0
            ? [{ term: 'Départs', value: plural(summary.startCount, 'lieu', 'lieux') }]
            : []),
        ]
      : [{ term: 'Au catalogue', value: loadFailed ? 'Indisponible' : 'Aucun parcours' }];

  return (
    <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <SheetHeader
        sheet="Catalogue des parcours"
        focus={{ x: 50, y: 50 }}
        title="Les parcours du peloton"
        description="Les traces roulées par le club, de la boucle du samedi aux grandes sorties. Filtrez par distance, dénivelé ou départ, puis ouvrez la fiche pour la carte et le GPX."
        legend={legend}
      />

      {summary.count === 0 ? (
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          {loadFailed ? (
            <EmptyState
              icon={ArrowPathIcon}
              title="Catalogue indisponible"
              description="Les parcours n’ont pas pu être chargés. Réessayez dans un instant."
              primaryAction={{ label: 'Réessayer', icon: ArrowPathIcon, onClick: () => window.location.reload() }}
            />
          ) : (
            <EmptyState
              icon={MapIcon}
              title="Aucun parcours au catalogue"
              description="Les traces ajoutées par le club apparaîtront ici. En attendant, les sorties prévues sont au calendrier."
              primaryAction={{ label: 'Voir le calendrier', href: '/calendrier', icon: CalendarDaysIcon }}
            />
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
          {/* ── Toolbar ── */}
          <div className="flex flex-col gap-4 border-b border-line py-6 sm:flex-row sm:items-end dark:border-night-line">
            <div className="min-w-0 flex-1">
              <label htmlFor="traces-recherche" className={fieldLabel}>
                Rechercher
              </label>
              <div className="relative">
                <MagnifyingGlassIcon
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id="traces-recherche"
                  type="search"
                  value={filters.query}
                  onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && filters.query) {
                      e.preventDefault();
                      setFilters({ ...filters, query: '' });
                    }
                  }}
                  placeholder="Nom, commune, direction… ( / )"
                  autoComplete="off"
                  enterKeyHint="search"
                  className={cn(fieldBox, 'pl-9 pr-10 [&::-webkit-search-cancel-button]:hidden')}
                />
                {filters.query && (
                  <button
                    type="button"
                    onClick={() => setFilters({ ...filters, query: '' })}
                    aria-label="Effacer la recherche"
                    className="absolute right-0 top-0 flex size-11 items-center justify-center text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
                  >
                    <XMarkIcon className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDrawerOpen(true)}
                className="lg:hidden"
                aria-haspopup="dialog"
              >
                <AdjustmentsHorizontalIcon className="size-4" aria-hidden="true" />
                Filtres
                {facetCount > 0 && (
                  <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-legend leading-5 tabular-nums text-white">
                    {facetCount}
                  </span>
                )}
              </Button>

              <div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
                <label htmlFor="traces-tri" className={fieldLabel}>
                  Trier par
                </label>
                <div className="relative">
                  <select
                    id="traces-tri"
                    value={sort}
                    onChange={(e) => setState((s) => ({ ...s, sort: e.target.value as CatalogueSort }))}
                    className={cn(fieldBox, 'ign-select cursor-pointer appearance-none py-0 pl-3 pr-9 leading-[44px]')}
                  >
                    {SORT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon
                    className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 lg:grid lg:grid-cols-12 lg:gap-10">
            {/* ── Filters (desktop) ── */}
            <aside aria-labelledby="traces-filtres-titre" className="hidden lg:col-span-3 lg:block">
              <h2 id="traces-filtres-titre" className="sr-only">
                Filtres
              </h2>
              <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-contain pb-6 pr-3 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] dark:[scrollbar-color:var(--color-night-line)_transparent]">
                {filterPanel('desktop')}
              </div>
            </aside>

            {/* ── Results ── */}
            <section aria-labelledby="traces-resultats" className="lg:col-span-9">
              <div className="mb-5 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div aria-live="polite" className="flex items-baseline gap-1.5">
                    <h2 id="traces-resultats" className="font-semiwide text-lg font-extrabold tabular-nums text-ink dark:text-snow">
                      {plural(shown.length, 'parcours', 'parcours')}
                    </h2>
                    {shown.length !== summary.count && (
                      <span className="text-sm tabular-nums text-ink-3 dark:text-snow-3">sur {formatNumber(summary.count)}</span>
                    )}
                  </div>
                  <div role="group" aria-label="Affichage" className="inline-flex shrink-0 rounded-md border border-line bg-white p-0.5 dark:border-night-line dark:bg-night-2">
                    {VIEWS.map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={view === id}
                        onClick={() => setState((s) => ({ ...s, view: id }))}
                        title={`Affichage en ${label.toLowerCase()}`}
                        className={cn(
                          'flex min-h-11 items-center gap-1.5 rounded-sm px-3 font-narrow sm:min-h-9 text-xs font-bold uppercase tracking-[0.08em] transition-colors duration-150',
                          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand',
                          view === id
                            ? 'bg-ink text-white dark:bg-snow dark:text-night'
                            : 'text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow'
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {chips.length > 0 && (
                  <ul className="flex flex-wrap items-center gap-2" aria-label="Filtres actifs">
                    {chips.map((chip) => (
                      <li key={`${chip.facet}-${chip.value}`}>
                        <button
                          type="button"
                          onClick={() => setFilters(removeChip(filters, chip))}
                          aria-label={`Retirer le filtre ${chip.label}`}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink py-1 pl-3 pr-2 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:bg-snow dark:text-night dark:hover:bg-snow-2"
                        >
                          {chip.label}
                          <XMarkIcon className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="min-h-9 px-1 text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink dark:text-snow dark:decoration-night-line dark:hover:decoration-snow"
                      >
                        Tout effacer
                      </button>
                    </li>
                  </ul>
                )}
              </div>

              {shown.length === 0 ? (
                <EmptyState
                  icon={MagnifyingGlassIcon}
                  title="Aucun parcours ne correspond"
                  description="Élargissez la distance, retirez un départ ou essayez un autre mot."
                  primaryAction={{ label: 'Effacer les filtres', onClick: clearFilters }}
                />
              ) : view === 'liste' ? (
                <TraceTable entries={shown} />
              ) : view === 'nuage' ? (
                <TraceScatter entries={shown} />
              ) : view === 'carte' ? (
                <TraceCatalogueMap entries={shown} />
              ) : (
                <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {shown.map((entry, index) => (
                    <li
                      key={entry.trace.id}
                      className={cn('flex', index >= 6 && 'trace-card-deferred')}
                    >
                      <TraceCard
                        trace={entry.trace}
                        entry={entry}
                        wind={wind}
                        priority={index < 2}
                        className="w-full"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ── Filters (phone and tablet) ── */}
      <Dialog open={drawerOpen} onClose={setDrawerOpen} className="relative z-50 lg:hidden">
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
                onClick={() => setDrawerOpen(false)}
                aria-label="Fermer les filtres"
                className="-mr-2 flex size-11 items-center justify-center rounded-sm text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
              >
                <XMarkIcon className="size-6" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-5">{filterPanel('tiroir')}</div>
            <div className="flex items-center gap-3 border-t border-line px-4 py-3 dark:border-night-line">
              <Button type="button" variant="ghost" onClick={clearFilters} disabled={facetCount === 0}>
                Effacer
              </Button>
              <Button type="button" className="flex-1" onClick={() => setDrawerOpen(false)}>
                {shown.length === 0 ? 'Aucun parcours' : `Voir ${plural(shown.length, 'parcours', 'parcours')}`}
              </Button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </div>
  );
}
