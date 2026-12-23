'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowPathIcon, ArrowsPointingInIcon, ArrowsPointingOutIcon, PauseIcon, PlayIcon } from '@heroicons/react/24/solid';
import { buildFilmTimeline, filmChapters, type YearFilmData } from '@/app/lib/year-film';
import { useDarkSheet } from '@/app/hooks/useDarkSheet';
import { cn } from '@/app/utils/cn';
import type { FilmHandle } from './mount-film';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const PHONE = '(max-width: 767px), (pointer: coarse)';
/** Longest step of the film's clock: a slow frame slows the film down instead of skipping. */
const MAX_STEP = 0.08;
/** Seconds the arrow keys move the film by. */
const KEY_STEP = 3;

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * « Le film de l'année », played on its own once it is on screen: play and pause (also a tap on
 * the picture), a time slider, one button per chapter, full screen where the browser allows it.
 * It stops off screen and in a hidden tab. With reduced motion nothing plays by itself: the stage
 * shows the last frame, and the film stays one press away.
 *
 * The stage is decorative (aria-hidden): the season is told in text below it.
 */
export default function YearFilm({ data }: { data: YearFilmData }): React.ReactElement {
  const timeline = useMemo(() => buildFilmTimeline(data), [data]);
  const chapters = useMemo(() => filmChapters(timeline, data), [timeline, data]);
  const dark = useDarkSheet();
  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const filmRef = useRef<FilmHandle | null>(null);
  /** The film's time lives outside React: it changes on every frame. */
  const timeRef = useRef(0);
  const wantsRef = useRef(true);
  const wakeRef = useRef<() => void>(() => undefined);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const show = useCallback(
    (t: number): void => {
      timeRef.current = t;
      filmRef.current?.seek(t);
      const slider = sliderRef.current;
      let index = 0;
      chapters.forEach((c, i) => {
        if (t + 0.05 >= c.start) index = i;
      });
      if (slider) {
        slider.value = String(t);
        slider.style.setProperty('--played', `${((t / timeline.duration) * 100).toFixed(2)}%`);
        slider.setAttribute('aria-valuetext', `${clock(t)} sur ${clock(timeline.duration)}, ${chapters[index]?.label ?? ''}`);
      }
      if (clockRef.current) clockRef.current.textContent = clock(t);
      setCurrent(index);
      setEnded(t >= timeline.duration);
    },
    [chapters, timeline]
  );

  useEffect(() => {
    const box = boxRef.current;
    const section = sectionRef.current;
    if (!box || !section) return;
    const reduced = window.matchMedia(REDUCED_MOTION);
    const phone = window.matchMedia(PHONE).matches;
    let gone = false;
    let film: FilmHandle | null = null;
    let raf = 0;
    let last = 0;
    let onScreen = false;
    let density = Math.min(window.devicePixelRatio || 1, 2);
    let slow = 0;
    const pointer = { x: 0, y: 0, strength: 0, target: 0 };

    const fit = (): void => {
      const { width, height } = box.getBoundingClientRect();
      if (width > 0 && height > 0) film?.resize(width, height, density);
    };

    const tick = (now: number): void => {
      raf = 0;
      if (gone || !film) return;
      const step = last ? (now - last) / 1000 : 0;
      last = now;
      const runs = wantsRef.current && onScreen && !document.hidden;
      setPlaying(runs && timeRef.current < timeline.duration);

      // A card that cannot keep up gets fewer pixels, never a jerky film.
      if (runs && step > 0) {
        slow = step > 0.03 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 24 && density > 0.8) {
          density = Math.max(0.75, density * 0.75);
          slow = 0;
          fit();
        }
      }
      const gap = pointer.target - pointer.strength;
      pointer.strength = Math.abs(gap) < 0.01 ? pointer.target : pointer.strength + gap * 0.12;
      film.point(pointer.x, pointer.y, pointer.strength);

      const next = runs ? Math.min(timeline.duration, timeRef.current + Math.min(step, MAX_STEP)) : timeRef.current;
      show(next);
      if (next >= timeline.duration && wantsRef.current) {
        wantsRef.current = false;
        setPlaying(false);
      }
      if ((wantsRef.current && runs) || pointer.strength !== pointer.target) raf = requestAnimationFrame(tick);
      else last = 0;
    };
    const wake = (): void => {
      if (raf || !film || gone) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;

    const load = async (): Promise<void> => {
      // The figures are drawn from the page's own face: it has to be there first.
      const family = getComputedStyle(box).fontFamily;
      const [{ mountFilm }] = await Promise.all([
        import('./mount-film'),
        document.fonts?.load(`800 expanded 100px ${family}`, '0123456789').catch(() => undefined),
      ]);
      if (gone) return;
      film = mountFilm(box, data, { endOnDay: !dark, phone });
      filmRef.current = film;
      if (reduced.matches && timeRef.current === 0) {
        wantsRef.current = false;
        timeRef.current = timeline.duration;
      }
      fit();
      show(timeRef.current);
      wake();
    };

    // The film is fetched when the reader gets near it, and plays while most of it is on screen.
    let asked = false;
    const near = new IntersectionObserver(
      (entries) => {
        if (asked || !entries.some((e) => e.isIntersecting)) return;
        asked = true;
        near.disconnect();
        void load();
      },
      { rootMargin: '800px 0px' }
    );
    near.observe(box);
    const seen = new IntersectionObserver(
      (entries) => {
        onScreen = entries[entries.length - 1].intersectionRatio >= 0.55;
        if (!onScreen) setPlaying(false);
        wake();
      },
      { threshold: [0, 0.55, 1] }
    );
    seen.observe(box);

    const onPointer = (e: PointerEvent): void => {
      if (reduced.matches || e.pointerType !== 'mouse') return;
      const r = box.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2 * (r.width / r.height);
      pointer.y = -((e.clientY - r.top) / r.height - 0.5) * 2;
      pointer.target = 1;
      wake();
    };
    const onLeave = (): void => {
      pointer.target = 0;
      wake();
    };
    const onExpand = (): void => setExpanded(document.fullscreenElement === section);
    setCanExpand(Boolean(document.fullscreenEnabled));
    const size = new ResizeObserver(fit);
    size.observe(box);
    box.addEventListener('pointermove', onPointer);
    box.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('fullscreenchange', onExpand);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      near.disconnect();
      seen.disconnect();
      size.disconnect();
      box.removeEventListener('pointermove', onPointer);
      box.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', wake);
      document.removeEventListener('fullscreenchange', onExpand);
      wakeRef.current = () => undefined;
      filmRef.current = null;
      film?.destroy();
    };
  }, [data, timeline, show, dark]);

  const play = (from?: number): void => {
    if (from !== undefined) show(from);
    wantsRef.current = true;
    wakeRef.current();
  };
  const toggle = (): void => {
    if (ended) play(0);
    else if (playing) {
      wantsRef.current = false;
      setPlaying(false);
    } else play();
  };
  const seek = (t: number): void => {
    show(Math.min(Math.max(t, 0), timeline.duration));
    wakeRef.current();
  };
  const expand = (): void => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void sectionRef.current?.requestFullscreen().catch(() => setCanExpand(false));
  };

  const MainIcon = ended ? ArrowPathIcon : playing ? PauseIcon : PlayIcon;
  const mainLabel = ended ? 'Revoir le film' : playing ? 'Mettre en pause' : 'Lire le film';
  const control =
    'inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-snow dark:hover:text-brand-soft';

  return (
    <section
      ref={sectionRef}
      id="film"
      aria-label={`Le film de la saison ${data.year}`}
      className="flex h-[calc(100svh-4rem)] min-h-[30rem] -scroll-mt-4 flex-col border-y border-line bg-paper dark:border-night-line dark:bg-night"
    >
      <div
        ref={boxRef}
        className="relative min-h-0 flex-1 cursor-pointer overflow-hidden bg-night"
        aria-hidden="true"
        data-testid="year-film-stage"
        onClick={toggle}
      />
      <div className="px-3 pb-2 pt-1 sm:px-6">
        <div className="flex items-center gap-2 sm:gap-3">
          <button type="button" onClick={toggle} aria-label={mainLabel} title={mainLabel} className={cn(control, '-ml-2')}>
            <MainIcon className="size-6" aria-hidden="true" />
          </button>
          <input
            ref={sliderRef}
            type="range"
            min={0}
            max={timeline.duration}
            step="any"
            defaultValue={0}
            aria-label="Position dans le film"
            onInput={(e) => seek(Number(e.currentTarget.value))}
            onKeyDown={(e) => {
              const by = { ArrowRight: KEY_STEP, ArrowUp: KEY_STEP, ArrowLeft: -KEY_STEP, ArrowDown: -KEY_STEP }[e.key];
              if (by === undefined) return;
              e.preventDefault();
              seek(timeRef.current + by);
            }}
            className={cn(
              'h-11 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent focus-visible:outline-2 focus-visible:outline-brand',
              '[--track:linear-gradient(90deg,var(--color-brand)_var(--played,0%),var(--color-line-strong)_var(--played,0%))] dark:[--track:linear-gradient(90deg,var(--color-brand)_var(--played,0%),var(--color-night-line-strong)_var(--played,0%))]',
              '[&::-webkit-slider-runnable-track]:h-0.5 [&::-webkit-slider-runnable-track]:[background:var(--track)] [&::-moz-range-track]:h-0.5 [&::-moz-range-track]:[background:var(--track)]',
              '[&::-webkit-slider-thumb]:-mt-[7px] [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-brand',
              '[&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-brand'
            )}
          />
          <span className="font-narrow text-xs font-bold tabular-nums text-ink-3 dark:text-snow-3" aria-hidden="true">
            <span ref={clockRef}>0:00</span> / {clock(timeline.duration)}
          </span>
          {canExpand && (
            <button
              type="button"
              onClick={expand}
              aria-label={expanded ? 'Quitter le plein écran' : 'Plein écran'}
              title={expanded ? 'Quitter le plein écran' : 'Plein écran'}
              className={cn(control, '-mr-2')}
            >
              {expanded ? <ArrowsPointingInIcon className="size-5" aria-hidden="true" /> : <ArrowsPointingOutIcon className="size-5" aria-hidden="true" />}
            </button>
          )}
        </div>
        <nav aria-label="Chapitres du film">
          <ol className="flex items-center justify-between gap-0.5">
            {chapters.map((c, i) => {
              const isMonth = c.id.startsWith('m');
              return (
                <li key={c.id} className={cn('min-w-0', isMonth ? 'flex-1 sm:flex-none' : 'hidden sm:block')}>
                  <button
                    type="button"
                    onClick={() => play(c.start)}
                    aria-label={c.label}
                    aria-current={i === current ? 'step' : undefined}
                    className={cn(
                      'min-h-[44px] w-full rounded-sm px-0.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors sm:min-w-[32px] sm:px-1.5',
                      'hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:text-brand-soft',
                      i === current ? 'text-brand dark:text-brand-soft' : i < current ? 'text-ink dark:text-snow' : 'text-ink-3 dark:text-snow-3'
                    )}
                  >
                    {c.short}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </section>
  );
}
