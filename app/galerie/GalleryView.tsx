'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import type { PhotoAlbum } from '../types';
import {
  ArrowsUpDownIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  FunnelIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  TagIcon,
  XMarkIcon,
  AdjustmentsHorizontalIcon,
} from '@heroicons/react/24/outline';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useAuthOptional } from '../context/AuthContext';
import { ScrollTrigger } from '../lib/motion';
import AnimatedContent from '../components/reactbits/AnimatedContent';
import Counter from '../components/reactbits/Counter';
import AlbumCard from './AlbumCard';
import AlbumDialog from './AlbumDialog';
import FeaturedReel from './FeaturedReel';
import Lightbox from './Lightbox';
import { albumImages, canSeeAlbum, syncGalleryUrl, transitionName } from './photo';
import { canMorph, morph } from './morph';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { cn } from '../utils/cn';

interface GalleryViewProps {
  initialAlbums: PhotoAlbum[];
  isAuthenticated?: boolean;
  /** Album to open on load (deep link `/galerie?album=<id>`, used by the admin list and shared links). */
  initialAlbumId?: string;
  /** Photo to open in the viewer on load, 1-based (`/galerie?album=<id>&photo=<n>`). */
  initialPhoto?: number;
}

type SortKey = 'recent' | 'oldest' | 'photos';

const PAGE_SIZE = 18;
const FEATURED_MAX = 8;
const CATEGORIES = ['all', 'Sorties', 'Ardennes & Stages', 'Événements', 'Équipements'] as const;

interface ViewerState {
  index: number;
  playing: boolean;
}

/** Filter chip (season / theme). `selected` picks the ink or the route-red fill. */
const chipBase =
  'min-h-[44px] inline-flex items-center justify-center gap-2 rounded-sm px-3.5 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const chipIdle =
  'bg-paper-2 text-ink-2 hover:text-ink hover:bg-line border border-line dark:bg-night-3 dark:text-snow-2 dark:hover:text-white dark:border-night-line';
const chipInk = 'bg-ink text-white dark:bg-white dark:text-ink shadow-2xs';
const chipRed = 'bg-brand text-white shadow-2xs';
const countBase = 'px-1.5 py-0.5 rounded-xs font-narrow text-micro font-bold tabular-nums';
const countIdle = 'bg-line/70 dark:bg-night-line text-ink-3 dark:text-snow-3';
const countInk = 'bg-white/20 text-white dark:bg-black/20 dark:text-ink';
const countRed = 'bg-black/25 text-white';

function albumsLabel(n: number): string {
  return `${n} ${n > 1 ? 'albums' : 'album'}`;
}

/**
 * The photo archive of the club: featured albums on a reel, a search and filter table, the album
 * plates (revealed as they come into view, reflowing in place when the filters change), the album
 * sheet and the full-screen viewer. The open album and photo live in the address, so a link opens
 * them again.
 */
export default function GalleryView({
  initialAlbums,
  isAuthenticated: isAuthenticatedProp,
  initialAlbumId,
  initialPhoto,
}: GalleryViewProps): React.ReactElement {
  const auth = useAuthOptional();
  const isAuthed = isAuthenticatedProp !== undefined ? isAuthenticatedProp : Boolean(auth?.isAuthenticated);
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  // Phone: seasons and themes live in a drawer instead of two scrolling chip rows.
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  const [activeId, setActiveId] = useState<string | null>(() =>
    initialAlbums.some((a) => a.id === initialAlbumId) ? (initialAlbumId as string) : null
  );
  const [viewer, setViewer] = useState<ViewerState | null>(() => {
    const album = initialAlbums.find((a) => a.id === initialAlbumId);
    if (!album || !initialPhoto || !canSeeAlbum(album, isAuthed)) return null;
    const index = initialPhoto - 1;
    return index >= 0 && index < albumImages(album).length ? { index, playing: false } : null;
  });
  const [lastPhoto, setLastPhoto] = useState<number | null>(null);
  // Aspect ratios measured as prints load: one map for the life of the gallery, shared with the viewer.
  const [ratios] = useState(() => new Map<string, number>());

  const gridRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  const activeAlbum = useMemo(() => initialAlbums.find((a) => a.id === activeId) ?? null, [initialAlbums, activeId]);
  const activeImages = albumImages(activeAlbum);
  const filtersActive = selectedYear !== 'all' || selectedCategory !== 'all' || searchQuery !== '';

  // ── Filters ────────────────────────────────────────────────────────────

  /**
   * Applies a filter change inside a view transition, so the plates that stay slide to their new
   * place and the others fade out or in (modern-web-guidance: group-element-transitions). Only the
   * plates near the viewport are named: the rest of the page cross-fades.
   */
  const reflow = useCallback((update: () => void): void => {
    const grid = gridRef.current;
    // Under the phone filter drawer the grid is hidden, and a transition would paint over the drawer.
    if (!grid || !canMorph() || drawerOpen) {
      update();
      return;
    }
    const named: HTMLElement[] = [];
    const nameCards = (): void => {
      grid.querySelectorAll<HTMLElement>('[data-album-card]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > window.innerHeight + 200) return;
        el.style.viewTransitionName = transitionName('album', el.dataset.albumCard ?? '');
        el.style.setProperty('view-transition-class', 'album-card');
        named.push(el);
      });
    };
    nameCards();
    const doc = document as Document & { startViewTransition: (cb: () => void) => { finished: Promise<void> } };
    const transition = doc.startViewTransition(() => {
      flushSync(update);
      nameCards();
    });
    transition.finished
      .catch(() => undefined)
      .finally(() => named.forEach((el) => (el.style.viewTransitionName = '')));
  }, [drawerOpen]);

  const handleSelectYear = (yr: number | 'all'): void =>
    reflow(() => {
      setSelectedYear(yr);
      setVisibleCount(PAGE_SIZE);
    });

  const handleSelectCategory = (cat: string): void =>
    reflow(() => {
      setSelectedCategory(cat);
      setVisibleCount(PAGE_SIZE);
    });

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    setSearchQuery(e.target.value);
    setVisibleCount(PAGE_SIZE);
  };

  const clearSearch = (): void => {
    setSearchQuery('');
    setVisibleCount(PAGE_SIZE);
  };

  const handleResetFilters = (): void =>
    reflow(() => {
      setSelectedYear('all');
      setSelectedCategory('all');
      setSearchQuery('');
      setVisibleCount(PAGE_SIZE);
    });

  const handleSortChange = (e: { target: { value: string } }): void => {
    const next = e.target.value as SortKey;
    reflow(() => {
      setSortBy(next);
      setVisibleCount(PAGE_SIZE);
    });
  };

  const years = useMemo(() => {
    const set = new Set<number>();
    initialAlbums.forEach((a) => set.add(a.year));
    return Array.from(set).sort((a, b) => b - a);
  }, [initialAlbums]);

  const yearCounts = useMemo(() => {
    const counts = new Map<number, number>();
    initialAlbums.forEach((a) => counts.set(a.year, (counts.get(a.year) ?? 0) + 1));
    return counts;
  }, [initialAlbums]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: initialAlbums.length };
    CATEGORIES.forEach((c) => c !== 'all' && (counts[c] = 0));
    initialAlbums.forEach((a) => {
      if (counts[a.category] !== undefined) counts[a.category]++;
    });
    return counts;
  }, [initialAlbums]);

  const filteredAlbums = useMemo(() => {
    const query = normalise(searchQuery.trim());
    const filtered = initialAlbums.filter((album) => {
      if (selectedYear !== 'all' && album.year !== selectedYear) return false;
      if (selectedCategory !== 'all' && album.category !== selectedCategory) return false;
      if (query) {
        const haystack = normalise(`${album.title} ${album.description ?? ''} ${album.year} ${album.category}`);
        if (!query.split(/\s+/).every((word) => haystack.includes(word))) return false;
      }
      return true;
    });
    return filtered.sort((a, b) => {
      if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      if (sortBy === 'photos') return (b.photoCount || 0) - (a.photoCount || 0);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [initialAlbums, selectedYear, selectedCategory, searchQuery, sortBy]);

  const featuredAlbums = useMemo(
    () =>
      initialAlbums
        .filter((a) => a.featured)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, FEATURED_MAX),
    [initialAlbums]
  );

  const visibleAlbums = useMemo(() => filteredAlbums.slice(0, visibleCount), [filteredAlbums, visibleCount]);
  const hasMore = visibleCount < filteredAlbums.length;

  const handleLoadMore = useCallback((): void => {
    setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredAlbums.length));
  }, [filteredAlbums.length]);

  // Plates reveal on scroll: their triggers must follow the grid when filters move it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(frame);
  }, [visibleAlbums, filtersActive]);

  // Lay the next plates before the reader reaches the end of the grid (the button stays as a fallback).
  useEffect(() => {
    const sentinel = moreRef.current;
    if (!sentinel || !hasMore || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && handleLoadMore(),
      { rootMargin: '0px 0px 600px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, handleLoadMore, visibleCount]);

  // « / » jumps to the search field, as on most archives.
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

  // ── Album sheet and viewer ─────────────────────────────────────────────

  const openAlbum = useCallback((album: PhotoAlbum, cover: HTMLElement | null): void => {
    setLastPhoto(null);
    morph(() => setActiveId(album.id), {
      name: 'gallery-hero',
      from: cover,
      to: () => document.querySelector('[data-gallery-hero]'),
    });
    syncGalleryUrl(album.id);
  }, []);

  const closeAlbum = useCallback((): void => {
    const id = activeId;
    morph(
      () => {
        setActiveId(null);
        setViewer(null);
      },
      {
        name: 'gallery-hero',
        from: document.querySelector('[data-gallery-hero]'),
        to: () => (id ? document.querySelector(`[data-album-cover="${cssEscape(id)}"]`) : null),
      }
    );
    syncGalleryUrl(null);
  }, [activeId]);

  const albumClosedByBrowser = useCallback((): void => {
    setActiveId(null);
    setViewer(null);
    syncGalleryUrl(null);
  }, []);

  const openPhoto = useCallback(
    (index: number, from: HTMLElement | null, playing = false): void => {
      morph(() => setViewer({ index, playing }), {
        name: 'gallery-photo',
        from,
        to: () => document.querySelector('[data-viewer-photo]'),
      });
      syncGalleryUrl(activeId, index);
    },
    [activeId]
  );

  const closePhoto = useCallback((): void => {
    const index = viewer?.index ?? null;
    morph(
      () => {
        setViewer(null);
        setLastPhoto(index);
      },
      {
        name: 'gallery-photo',
        from: document.querySelector('[data-viewer-photo]'),
        to: () => (index === null ? null : document.querySelector(`[data-photo-index="${index}"]`)),
      }
    );
    syncGalleryUrl(activeId);
  }, [viewer, activeId]);

  const photoClosedByBrowser = useCallback((): void => {
    setLastPhoto(viewer?.index ?? null);
    setViewer(null);
    syncGalleryUrl(activeId);
  }, [viewer, activeId]);

  const changePhoto = useCallback(
    (index: number): void => {
      setViewer((v) => (v ? { ...v, index } : v));
      syncGalleryUrl(activeId, index);
    },
    [activeId]
  );

  const changePlaying = useCallback((playing: boolean): void => {
    setViewer((v) => (v && v.playing !== playing ? { ...v, playing } : v));
  }, []);

  const showViewer = viewer !== null && activeAlbum !== null && canSeeAlbum(activeAlbum, isAuthed) && activeImages.length > 0;

  const facetCount = (selectedYear !== 'all' ? 1 : 0) + (selectedCategory !== 'all' ? 1 : 0);

  /**
   * Season and theme chips. `row` = one scrolling line (desktop toolbar),
   * `wrap` = chips wrap onto several lines (phone drawer: everything visible, nothing to swipe).
   */
  const chipList = (layout: 'row' | 'wrap'): string =>
    layout === 'row' ? 'flex items-center gap-2 overflow-x-auto pb-1' : 'flex flex-wrap items-center gap-2';

  const renderSeasonChips = (layout: 'row' | 'wrap'): React.ReactElement => (
    <div className={chipList(layout)}>
      <button
        type="button"
        aria-pressed={selectedYear === 'all'}
        onClick={() => handleSelectYear('all')}
        className={cn(chipBase, selectedYear === 'all' ? chipInk : chipIdle)}
      >
        <span>Toutes les saisons</span>
        <span className={cn(countBase, selectedYear === 'all' ? countInk : countIdle)}>{initialAlbums.length}</span>
      </button>
      {years.map((yr) => {
        const isSelected = selectedYear === yr;
        return (
          <button
            key={yr}
            type="button"
            aria-pressed={isSelected}
            onClick={() => handleSelectYear(yr)}
            className={cn(chipBase, isSelected ? chipRed : chipIdle)}
          >
            <span className="tabular-nums">{yr}</span>
            <span className={cn(countBase, isSelected ? countRed : countIdle)}>{yearCounts.get(yr) ?? 0}</span>
          </button>
        );
      })}
    </div>
  );

  const renderThemeChips = (layout: 'row' | 'wrap'): React.ReactElement => (
    <div className={chipList(layout)}>
      {CATEGORIES.map((cat) => {
        const isSelected = selectedCategory === cat;
        return (
          <button
            key={cat}
            type="button"
            aria-pressed={isSelected}
            onClick={() => handleSelectCategory(cat)}
            className={cn(chipBase, isSelected ? chipInk : chipIdle)}
          >
            <span>{cat === 'all' ? 'Tous les thèmes' : cat}</span>
            <span className={cn(countBase, isSelected ? countInk : countIdle)}>{categoryCounts[cat] || 0}</span>
          </button>
        );
      })}
    </div>
  );

  const facetHeading = (Icon: typeof CalendarDaysIcon, label: string): React.ReactElement => (
    <div className="flex items-center gap-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
      <Icon className="size-4 text-brand-vif" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );

  return (
    <div className="space-y-10">
      {!isAuthed && (
        <div className="relative corner-ticks flex flex-col items-start justify-between gap-4 rounded-sm border border-line bg-paper-2/60 p-5 sm:flex-row sm:items-center sm:p-6 dark:border-night-line dark:bg-night-2 dark:[--tick:var(--color-snow-3)]">
          <div className="flex items-start gap-3.5 sm:items-center">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-sm border border-ink text-ink dark:border-snow-3 dark:text-snow">
              <LockClosedIcon className="size-5 text-brand-vif" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-semiwide text-sm font-extrabold uppercase tracking-tight text-ink sm:text-base dark:text-snow">
                Archives photographiques réservées aux membres
              </h3>
              <p className="text-xs leading-relaxed text-ink-2 sm:text-sm dark:text-snow-2">
                Pour respecter le droit à l&apos;image du peloton, la plupart des photos et des albums de sorties sont réservés aux cyclistes connectés.
              </p>
            </div>
          </div>
          <Link
            href="/login?redirect=/galerie"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-sm bg-brand px-4 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white shadow-2xs transition-colors hover:bg-brand-strong active:translate-y-px"
          >
            <LockClosedIcon className="size-3.5" aria-hidden="true" />
            <span>Connexion membre</span>
          </Link>
        </div>
      )}

      {!filtersActive && <FeaturedReel albums={featuredAlbums} isAuthed={isAuthed} onOpen={openAlbum} />}

      {/* ── Search & filter table (Tableau de repérage) ── */}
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
              onChange={handleSearchChange}
              onKeyDown={(e) => e.key === 'Escape' && searchQuery && (e.preventDefault(), clearSearch())}
              placeholder="Rechercher une sortie, un lieu…"
              aria-label="Rechercher dans les chroniques (sortie, col, lieu, mot-clé)"
              aria-keyshortcuts="/"
              className="w-full pl-10 pr-10 py-2.5 min-h-[44px] rounded-sm bg-paper dark:bg-night-3 border border-line dark:border-night-line font-sans text-base sm:text-sm text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand transition-colors [&::-webkit-search-cancel-button]:appearance-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={clearSearch}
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
              onClick={() => setDrawerOpen(true)}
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
                onChange={handleSortChange}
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

        {/* Row 2: Seasons (tablet and desktop; phone = drawer) */}
        <div className="hidden md:block pt-4 border-t border-line dark:border-night-line space-y-2.5">
          {facetHeading(CalendarDaysIcon, 'Saison :')}
          {renderSeasonChips('row')}
        </div>

        {/* Row 3: Categories (tablet and desktop; phone = drawer) */}
        <div className="hidden md:block pt-4 border-t border-line dark:border-night-line space-y-2.5">
          {facetHeading(TagIcon, 'Thème :')}
          {renderThemeChips('row')}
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
                  <button type="button" onClick={() => handleSelectYear('all')} className="cursor-pointer p-0.5 hover:text-brand-strong dark:hover:text-white" aria-label="Retirer le filtre de saison">
                    <XMarkIcon className="size-3.5" aria-hidden="true" />
                  </button>
                </span>
              )}
              {selectedCategory !== 'all' && (
                <span className="stamp-in inline-flex items-center gap-1.5 rounded-sm border border-line bg-paper-2 px-2.5 py-1 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink dark:border-night-line dark:bg-night-3 dark:text-snow">
                  <span>{selectedCategory}</span>
                  <button type="button" onClick={() => handleSelectCategory('all')} className="cursor-pointer p-0.5 hover:text-brand" aria-label="Retirer le filtre de thème">
                    <XMarkIcon className="size-3.5" aria-hidden="true" />
                  </button>
                </span>
              )}
              {searchQuery && (
                <span className="stamp-in inline-flex items-center gap-1.5 rounded-sm border border-line bg-paper-2 px-2.5 py-1 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-ink dark:border-night-line dark:bg-night-3 dark:text-snow">
                  <span>&ldquo;{searchQuery}&rdquo;</span>
                  <button type="button" onClick={clearSearch} className="cursor-pointer p-0.5 hover:text-brand" aria-label="Effacer la recherche">
                    <XMarkIcon className="size-3.5" aria-hidden="true" />
                  </button>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex min-h-[44px] cursor-pointer items-center font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand hover:text-brand-strong hover:underline dark:text-brand-soft"
            >
              <span className="sm:hidden">Tout effacer</span>
              <span className="hidden sm:inline">Réinitialiser tous les filtres</span>
            </button>
          </div>
        )}
      </section>

      {/* ── Results count ── */}
      <p aria-live="polite" className="px-1 font-narrow text-xs uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3">
        Affichage de{' '}
        <strong className="font-bold text-ink dark:text-snow">
          <Counter value={visibleAlbums.length} locale="fr-BE" fontSize="1em" fontWeight="inherit" intro={false} />
        </strong>{' '}
        sur{' '}
        <strong className="font-bold text-ink dark:text-snow">
          <Counter value={filteredAlbums.length} locale="fr-BE" fontSize="1em" fontWeight="inherit" intro={false} />
        </strong>{' '}
        chroniques
      </p>

      {/* ── Season & theme filters (phone) ── */}
      <Dialog open={drawerOpen} onClose={setDrawerOpen} className="relative z-50 md:hidden">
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
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 space-y-6">
              <div className="space-y-3">
                {facetHeading(CalendarDaysIcon, 'Saison')}
                {renderSeasonChips('wrap')}
              </div>
              <div className="pt-5 border-t border-line dark:border-night-line space-y-3">
                {facetHeading(TagIcon, 'Thème')}
                {renderThemeChips('wrap')}
              </div>
            </div>
            <div className="flex items-center gap-3 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-night-line">
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  reflow(() => {
                    setSelectedYear('all');
                    setSelectedCategory('all');
                    setVisibleCount(PAGE_SIZE);
                  })
                }
                disabled={facetCount === 0}
              >
                Effacer
              </Button>
              <Button type="button" className="flex-1" onClick={() => setDrawerOpen(false)}>
                {filteredAlbums.length === 0 ? 'Aucun album' : `Voir ${albumsLabel(filteredAlbums.length)}`}
              </Button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>

      {/* ── Album plates ── */}
      {filteredAlbums.length === 0 ? (
        <div className="relative corner-ticks space-y-4 rounded-sm border border-line bg-paper-2/40 p-10 text-center sm:p-14 dark:border-night-line dark:bg-night-2 dark:[--tick:var(--color-snow-3)]">
          <div className="stamp-in mx-auto flex h-12 w-12 items-center justify-center rounded-sm border border-ink text-ink dark:border-snow-3 dark:text-snow">
            <FunnelIcon className="size-6" aria-hidden="true" />
          </div>
          <div className="mx-auto max-w-md space-y-1.5">
            <h3 className="font-semiwide text-lg font-extrabold uppercase tracking-tight text-ink dark:text-snow">
              Aucun album ne correspond à votre recherche
            </h3>
            <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              Modifiez vos mots-clés ou sélectionnez une autre saison pour explorer les chroniques et recueils du club.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-sm bg-brand px-5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white shadow-2xs transition-colors hover:bg-brand-strong active:translate-y-px"
          >
            Voir tous les albums
          </button>
        </div>
      ) : (
        <div ref={gridRef} data-testid="album-grid" className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleAlbums.map((album, i) => (
            <AnimatedContent
              key={album.id}
              data-album-card={album.id}
              distance={36}
              duration={0.75}
              delay={(i % 3) * 0.08}
              threshold={0.08}
              className="h-full"
            >
              <AlbumCard album={album} isAuthed={isAuthed} onOpen={openAlbum} />
            </AnimatedContent>
          ))}
        </div>
      )}

      {/* ── Next plates ── */}
      {hasMore && (
        <div ref={moreRef} className="pt-2 text-center">
          <button
            type="button"
            onClick={handleLoadMore}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-sm border border-line bg-white px-6 py-3 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-ink shadow-2xs transition-colors hover:border-ink hover:bg-paper-2 active:translate-y-px dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-snow dark:hover:bg-night-3"
          >
            <span>Afficher plus d&apos;albums ({filteredAlbums.length - visibleCount} restants)</span>
            <ChevronDownIcon className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── Community contribution (Fiche de transmission) ── */}
      <AnimatedContent distance={28} duration={0.7} threshold={0.1}>
        <section
          aria-label="Transmettre des photographies"
          className="relative corner-ticks flex flex-col items-start justify-between gap-6 rounded-sm border border-line bg-paper-2/60 p-6 sm:flex-row sm:items-center sm:p-8 dark:border-night-line dark:bg-night-2 dark:[--tick:var(--color-snow-3)]"
        >
          <div className="space-y-1.5">
            <h3 className="font-semiwide text-lg font-extrabold uppercase tracking-tight text-ink dark:text-snow">
              Vous avez immortalisé une sortie du peloton ?
            </h3>
            <p className="max-w-2xl text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              Partagez vos photos avec le club. Les clichés sélectionnés enrichiront les archives officielles de la saison
              et seront mis à l&apos;honneur sur les chroniques du CC Saint-Martin Blanmont.
            </p>
          </div>
          <a
            href="mailto:contact@cc-blanmont.be?subject=Photos%20Sortie%20CC%20Blanmont"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-sm bg-brand px-5 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-white shadow-2xs transition-colors hover:bg-brand-strong active:translate-y-px"
          >
            Transmettre des photos
          </a>
        </section>
      </AnimatedContent>

      {activeAlbum && (
        <AlbumDialog
          key={activeAlbum.id}
          album={activeAlbum}
          isAuthed={isAuthed}
          ratios={ratios}
          revealIndex={viewer ? null : lastPhoto}
          onOpenPhoto={openPhoto}
          onRequestClose={closeAlbum}
          onClose={albumClosedByBrowser}
        />
      )}

      {showViewer && activeAlbum && viewer && (
        <Lightbox
          album={activeAlbum}
          images={activeImages}
          index={viewer.index}
          playing={viewer.playing}
          ratios={ratios}
          onIndexChange={changePhoto}
          onPlayingChange={changePlaying}
          onRequestClose={closePhoto}
          onClose={photoClosedByBrowser}
        />
      )}
    </div>
  );
}

/** Lower case without accents, so « eve » finds « Événements » and « liege » finds « Liège ». */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** CSS.escape where it exists (all browsers), a safe fallback elsewhere (tests). */
function cssEscape(value: string): string {
  return typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(value) : value.replace(/["\\]/g, '\\$&');
}
