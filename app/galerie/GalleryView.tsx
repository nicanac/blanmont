'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { PhotoAlbum } from '../types';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { useAuthOptional } from '../context/AuthContext';
import { ScrollTrigger } from '../lib/motion';
import AnimatedContent from '../components/reactbits/AnimatedContent';
import Counter from '../components/reactbits/Counter';
import AlbumCard from './AlbumCard';
import AlbumDialog from './AlbumDialog';
import FeaturedReel from './FeaturedReel';
import FilterDrawer from './FilterDrawer';
import GalleryFilterBar, { type FacetProps } from './GalleryFilterBar';
import { MembersOnlyNotice, NoAlbumsFound, SendPhotosCard } from './GalleryNotices';
import Lightbox from './Lightbox';
import { albumImages, albumVideos, canSeeAlbum, syncGalleryUrl, transitionName } from './photo';
import { canMorph, morph } from './morph';
import {
  PAGE_SIZE,
  albumYears,
  countByCategory,
  countByYear,
  cssEscape,
  featuredAlbums as pickFeatured,
  filterAlbums,
  type SortKey,
  type YearFilter,
} from './gallery-filters';

interface GalleryViewProps {
  initialAlbums: PhotoAlbum[];
  isAuthenticated?: boolean;
  /** Album to open on load (deep link `/galerie?album=<id>`, used by the admin list and shared links). */
  initialAlbumId?: string;
  /** Photo to open in the viewer on load, 1-based (`/galerie?album=<id>&photo=<n>`). */
  initialPhoto?: number;
}

interface ViewerState {
  index: number;
  playing: boolean;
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
  const [selectedYear, setSelectedYear] = useState<YearFilter>('all');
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
  const activeVideos = useMemo(() => albumVideos(activeAlbum), [activeAlbum]);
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

  const handleSelectYear = (yr: YearFilter): void =>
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

  const years = useMemo(() => albumYears(initialAlbums), [initialAlbums]);
  const yearCounts = useMemo(() => countByYear(initialAlbums), [initialAlbums]);
  const categoryCounts = useMemo(() => countByCategory(initialAlbums), [initialAlbums]);

  const filteredAlbums = useMemo(
    () => filterAlbums(initialAlbums, { year: selectedYear, category: selectedCategory, query: searchQuery, sortBy }),
    [initialAlbums, selectedYear, selectedCategory, searchQuery, sortBy]
  );

  const featuredAlbums = useMemo(() => pickFeatured(initialAlbums), [initialAlbums]);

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

  const facets: FacetProps = {
    years,
    yearCounts,
    categoryCounts,
    total: initialAlbums.length,
    selectedYear,
    selectedCategory,
    onSelectYear: handleSelectYear,
    onSelectCategory: handleSelectCategory,
  };

  const clearFacets = (): void =>
    reflow(() => {
      setSelectedYear('all');
      setSelectedCategory('all');
      setVisibleCount(PAGE_SIZE);
    });

  return (
    <div className="space-y-10">
      {!isAuthed && <MembersOnlyNotice />}

      {!filtersActive && <FeaturedReel albums={featuredAlbums} isAuthed={isAuthed} onOpen={openAlbum} />}

      <GalleryFilterBar
        facets={facets}
        searchRef={searchRef}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onClearSearch={clearSearch}
        sortBy={sortBy}
        onSortChange={handleSortChange}
        facetCount={facetCount}
        onOpenDrawer={() => setDrawerOpen(true)}
        filtersActive={filtersActive}
        onResetFilters={handleResetFilters}
      />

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
      <FilterDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        facets={facets}
        facetCount={facetCount}
        resultCount={filteredAlbums.length}
        onClearFacets={clearFacets}
      />

      {/* ── Album plates ── */}
      {filteredAlbums.length === 0 ? (
        <NoAlbumsFound onReset={handleResetFilters} />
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

      <SendPhotosCard />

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
          videos={activeVideos}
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
