'use client';

import React, { useEffect, useRef } from 'react';
import { shownPart } from '@/app/lib/brevet/dom';
import type { Cursor } from '@/app/lib/brevet/play';
import { cn } from '@/app/utils/cn';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

const MARGIN = 3;
/** Kept clear at the top (site header) and at the bottom when the target is brought into view. */
const EDGE = 88;

/** Nearest point of a box to a point. */
const clamp = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);

/**
 * The sighting frame around what to use now, and the road that leads to it from the coach: a dashed route, as on
 * the club's map. Both follow the element while the page scrolls or moves, and let every click through.
 */
export function Spotlight({ target }: { target: Element | null }): React.ReactElement | null {
  const frameRef = useRef<HTMLDivElement>(null);
  const roadRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const seen = target && shownPart(target);
    if (!seen) return;
    const box = seen.getBoundingClientRect();
    if (box.top < EDGE || box.bottom > window.innerHeight - EDGE) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      seen.scrollIntoView({ block: 'center', behavior: calm ? 'instant' : 'smooth' });
    }
    let frame = 0;
    const follow = (): void => {
      const [ring, road] = [frameRef.current, roadRef.current];
      const shown = target && shownPart(target);
      if (ring && road) {
        const r = shown?.getBoundingClientRect();
        ring.style.opacity = r ? '1' : '0';
        road.style.opacity = '0';
        if (r) {
          ring.style.transform = `translate(${r.left - MARGIN}px, ${r.top - MARGIN}px)`;
          ring.style.width = `${r.width + MARGIN * 2}px`;
          ring.style.height = `${r.height + MARGIN * 2}px`;
          const p = document.querySelector('[data-brevet-panel]')?.getBoundingClientRect();
          if (p) {
            // From the edge of the panel nearest to the target, to the edge of the target nearest to the panel.
            const to = { x: clamp(p.left + p.width / 2, r.left, r.right), y: clamp(p.top + p.height / 2, r.top, r.bottom) };
            const from = { x: clamp(to.x, p.left + 24, p.right - 24), y: clamp(to.y, p.top, p.bottom) };
            const length = Math.hypot(to.x - from.x, to.y - from.y);
            if (length > 56) {
              // A road bends: the control point leaves the straight line by a sixth of its length.
              const mid = { x: (from.x + to.x) / 2 + (to.y - from.y) / 6, y: (from.y + to.y) / 2 - (to.x - from.x) / 6 };
              const d = `M${from.x} ${from.y}Q${mid.x} ${mid.y} ${to.x} ${to.y}`;
              road.querySelectorAll('path').forEach((path) => path.setAttribute('d', d));
              road.style.opacity = '1';
            }
          }
        }
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [target]);

  if (!target) return null;
  return (
    <div data-brevet-coach aria-hidden="true" className="pointer-events-none print:hidden">
      <svg className="fixed inset-0 z-[64] size-full">
        <g ref={roadRef} className="brevet-road opacity-0">
          <path className="fill-none stroke-white/85 dark:stroke-night/80" strokeWidth={7} strokeLinecap="round" />
          <path className="brevet-road-line fill-none stroke-brand-vif" strokeWidth={3} strokeLinecap="round" />
        </g>
      </svg>
      <div ref={frameRef} className="brevet-frame fixed left-0 top-0 z-[65] opacity-0">
        <span className="brevet-frame-marks absolute inset-0" />
      </div>
    </div>
  );
}

/** The hand of « Montrez-moi ». */
export function GhostCursor({ cursor }: { cursor: Cursor | null }): React.ReactElement | null {
  if (!cursor) return null;
  return (
    <div
      aria-hidden="true"
      data-brevet-coach
      className="pointer-events-none fixed left-0 top-0 z-[82] translate-x-(--x) translate-y-(--y) transition-[translate] duration-500 ease-plot"
      style={{ '--x': `${cursor.x}px`, '--y': `${cursor.y}px` } as CSSVars}
    >
      <span
        className={cn(
          'absolute -left-6 -top-6 size-12 rounded-full border-2 border-brand-vif bg-brand-vif/20 transition-[scale,opacity] duration-150',
          cursor.press ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
        )}
      />
      <svg viewBox="0 0 24 24" className={cn('size-8 transition-[scale] duration-150', cursor.press && 'scale-90')}>
        <path d="M4 2.5 19.5 12l-6.8 1.3L9.2 19.5Z" className="fill-ink stroke-white" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
