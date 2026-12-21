'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildFilmTimeline, filmChapters, stageFor, STAGE_H, type YearFilmData } from '@/app/lib/year-film';
import { cn } from '@/app/utils/cn';
import { mountFilm } from './mount-film';

/** Scroll distance for one second of film. */
const PX_PER_SECOND = 100;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * « Le film de l'année », played by the scroll: a tall section holds a sticky stage, and how far
 * the section has scrolled is the film's time. With reduced motion the film is not played: the
 * stage shows its last frame, the whole loop ridden, and the chapter links are left out.
 * The stage is decorative (aria-hidden): the season is told in text below it.
 */
export default function YearFilm({ data }: { data: YearFilmData }): React.ReactElement {
  const timeline = useMemo(() => buildFilmTimeline(data), [data]);
  const chapters = useMemo(() => filmChapters(timeline, data), [timeline, data]);
  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const scrollLength = Math.round(timeline.duration * PX_PER_SECOND);

  useEffect(() => {
    const section = sectionRef.current;
    const box = boxRef.current;
    const stage = stageRef.current;
    if (!section || !box || !stage) return;
    const reduced = window.matchMedia(REDUCED_MOTION);
    const film = mountFilm(stage, data);

    let target = 0;
    let shown = -1;
    let raf = 0;
    let lastChapter = -1;

    const fit = (): void => {
      const { width, height } = box.getBoundingClientRect();
      const { w, scale } = stageFor(width, height);
      film.layout(w);
      stage.style.transform = `translate(${(width - w * scale) / 2}px, ${(height - STAGE_H * scale) / 2}px) scale(${scale})`;
    };

    const timeFromScroll = (): number => {
      if (reduced.matches) return timeline.duration;
      const rect = section.getBoundingClientRect();
      const travel = rect.height - box.getBoundingClientRect().height;
      const p = travel > 0 ? Math.min(Math.max(-rect.top / travel, 0), 1) : 0;
      return p * timeline.duration;
    };

    const syncChapter = (t: number): void => {
      let idx = 0;
      chapters.forEach((c, i) => {
        if (t + 0.05 >= c.start) idx = i;
      });
      if (idx !== lastChapter) {
        lastChapter = idx;
        setCurrent(idx);
      }
    };

    const paint = (t: number): void => {
      film.seek(t);
      if (barRef.current) barRef.current.style.transform = `scaleX(${(t / timeline.duration).toFixed(4)})`;
    };

    // The film follows the scroll with a short ease, so a wheel notch reads as motion, not a jump.
    const tick = (): void => {
      raf = 0;
      const gap = target - shown;
      const next = shown < 0 || reduced.matches || Math.abs(gap) < 0.01 ? target : shown + gap * 0.2;
      shown = next;
      paint(next);
      if (next !== target) raf = requestAnimationFrame(tick);
    };
    const onScroll = (): void => {
      target = timeFromScroll();
      // Keep the chapter scrubber locked to the scroll target (no off-by-one ease lag).
      syncChapter(target);
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onResize = (): void => {
      fit();
      onScroll();
    };

    fit();
    onScroll();
    const ro = new ResizeObserver(onResize);
    ro.observe(box);
    window.addEventListener('scroll', onScroll, { passive: true });
    reduced.addEventListener('change', onScroll);
    return () => {
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      reduced.removeEventListener('change', onScroll);
      cancelAnimationFrame(raf);
      film.destroy();
    };
  }, [data, timeline, chapters]);

  const jump = (start: number): void => {
    const section = sectionRef.current;
    const box = boxRef.current;
    if (!section || !box) return;
    const travel = section.offsetHeight - box.offsetHeight;
    const top = section.getBoundingClientRect().top + window.scrollY + (start / timeline.duration) * travel + 2;
    window.scrollTo({ top, behavior: window.matchMedia(REDUCED_MOTION).matches ? 'auto' : 'smooth' });
  };

  return (
    <section
      ref={sectionRef}
      aria-label={`Le film de la saison ${data.year}`}
      // The section's height is the film's length in scroll: computed from the data, so it is set here.
      style={{ '--film-scroll': `${scrollLength}px` } as React.CSSProperties}
      className="relative h-[calc(var(--film-scroll)+100svh-4rem)] motion-reduce:h-auto"
    >
      <div className="sticky top-16 flex h-[calc(100svh-4rem)] flex-col border-y border-line bg-paper motion-reduce:static motion-reduce:h-[min(70svh,56vw)] dark:border-night-line dark:bg-night">
        <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden" aria-hidden="true">
          <div ref={stageRef} className="absolute left-0 top-0 origin-top-left" />
        </div>
        <nav
          aria-label="Chapitres du film"
          className="border-t border-line bg-paper px-3 py-2 motion-reduce:hidden sm:px-6 dark:border-night-line dark:bg-night"
        >
          <div className="relative mb-2 h-0.5 bg-line dark:bg-night-line">
            <div ref={barRef} className="absolute inset-y-0 left-0 w-full origin-left scale-x-0 bg-brand" />
          </div>
          <ol className="flex items-center justify-between gap-1 overflow-x-auto">
            {chapters.map((c, i) => {
              const isMonth = c.id.startsWith('m');
              return (
                <li key={c.id} className={cn(!isMonth && i > 0 && i < chapters.length - 1 && 'hidden sm:block')}>
                  <button
                    type="button"
                    onClick={() => jump(c.start)}
                    aria-label={c.label}
                    aria-current={i === current ? 'step' : undefined}
                    className={cn(
                      'min-h-[44px] min-w-[32px] rounded-sm px-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] tabular-nums transition-colors',
                      'hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                      i === current ? 'text-brand' : i < current ? 'text-ink dark:text-snow' : 'text-ink-3 dark:text-snow-3'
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
