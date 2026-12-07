'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PauseIcon, PlayIcon } from '@heroicons/react/24/solid';
import { cn } from '@/app/utils/cn';
import { PACELINE_STEPS } from './data';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

const RIDERS = ['A', 'B', 'C', 'D', 'E'] as const;
const LINE_Y = 120;
const WIND_Y = 70;
const HEAD_X = 540;
const GAP = 84;
const STEP_MS = 2600;
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

// Reduced motion: no autoplay, the steps are driven by hand only.
function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
const readReducedMotion = (): boolean => window.matchMedia(REDUCED_QUERY).matches;

/**
 * Where each rider is at a moment of the rotation. `tick` counts steps from the
 * start: every 4 steps the next rider takes the front, so the loop never jumps.
 * Exported for tests.
 */
export function pacelinePositions(tick: number): Record<string, { x: number; y: number; pulling: boolean }> {
  const cycle = Math.floor(tick / 4);
  const step = tick % 4;
  const order = RIDERS.map((_, i) => RIDERS[(i + cycle) % RIDERS.length]);
  const result: Record<string, { x: number; y: number; pulling: boolean }> = {};

  order.forEach((rider, i) => {
    if (i === 0) {
      if (step < 2) result[rider] = { x: HEAD_X, y: LINE_Y, pulling: true };
      else if (step === 2) result[rider] = { x: HEAD_X - GAP * 1.6, y: WIND_Y, pulling: true };
      else result[rider] = { x: HEAD_X - GAP * 4, y: LINE_Y, pulling: true };
      return;
    }
    const slot = step < 2 ? i : i - 1;
    result[rider] = { x: HEAD_X - GAP * slot, y: LINE_Y, pulling: false };
  });
  return result;
}

/** The relay in four beats: plays by itself in view, pauses on demand, steps by hand. */
export default function PacelineLoop(): React.ReactElement {
  const [tick, setTick] = useState(0);
  // null until the visitor chooses: then autoplay follows the motion preference.
  const [choice, setChoice] = useState<boolean | null>(null);
  const [visible, setVisible] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, readReducedMotion, () => true);
  const playing = choice ?? !reducedMotion;
  const setPlaying = setChoice;
  const rootRef = useRef<HTMLDivElement>(null);
  const step = tick % 4;
  const positions = pacelinePositions(tick);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.4 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const id = window.setInterval(() => setTick((t) => t + 1), STEP_MS);
    return () => window.clearInterval(id);
  }, [playing, visible]);

  const goTo = (s: number): void => {
    setPlaying(false);
    setTick((t) => Math.floor(t / 4) * 4 + s);
  };

  return (
    <div ref={rootRef} className="grid gap-6 lg:grid-cols-12 lg:gap-8">
      <figure className="neatline bg-white p-3 [--nl:var(--color-ink)] dark:bg-night-2 dark:[--nl:var(--color-snow-3)] sm:p-4 lg:col-span-7">
        <svg viewBox="140 30 500 150" className="h-auto w-full" role="img" aria-label={`Temps ${step + 1} sur 4 : ${PACELINE_STEPS[step].title}.`}>
          <rect width="640" height="190" className="fill-paper-2 dark:fill-night" />
          <line x1="0" y1="96" x2="640" y2="96" strokeWidth="1" strokeDasharray="6 8" className="stroke-ink-3/50" />
          <line x1="0" y1="160" x2="640" y2="160" strokeWidth="2" className="stroke-ink-3" />

          {/* Head wind, the reason the line turns */}
          <g className="stroke-hydro" strokeWidth="1.5" fill="none" strokeLinecap="round">
            {[40, 70, 100].map((y) => (
              <path key={y} d={`M630 ${y}h-40m6-5-6 5 6 5`} />
            ))}
          </g>
          <text x="610" y="128" textAnchor="middle" className="fill-hydro font-narrow text-micro font-bold uppercase tracking-[0.12em]">
            Vent
          </text>

          {RIDERS.map((rider) => {
            const p = positions[rider];
            return (
              <g
                key={rider}
                style={{ '--x': `${p.x}px`, '--y': `${p.y}px` } as CSSVars}
                className="[translate:var(--x)_var(--y)] transition-[translate] duration-[1400ms] ease-(--ease-plot) motion-reduce:transition-none"
              >
                <line x1="-26" y1="0" x2="26" y2="0" strokeWidth="2.5" strokeLinecap="round" className={p.pulling ? 'stroke-brand' : 'stroke-ink dark:stroke-snow'} />
                <line x1="-34" y1="0" x2="-18" y2="0" strokeWidth="6" strokeLinecap="round" className={p.pulling ? 'stroke-brand' : 'stroke-ink dark:stroke-snow'} />
                <line x1="18" y1="0" x2="34" y2="0" strokeWidth="6" strokeLinecap="round" className={p.pulling ? 'stroke-brand' : 'stroke-ink dark:stroke-snow'} />
                <circle r="8" className={p.pulling ? 'fill-brand' : 'fill-ink dark:fill-snow'} />
                <text y="3.5" textAnchor="middle" className="fill-white font-narrow text-micro font-bold dark:fill-night">
                  {rider}
                </text>
              </g>
            );
          })}

          {/* The elbow flick, on beat 2 */}
          <g className={cn('transition-opacity duration-300 motion-reduce:transition-none', step === 1 ? 'opacity-100' : 'opacity-0')}>
            <path d={`M${HEAD_X - 6} ${LINE_Y - 14}q-10-18-28-16`} strokeWidth="2" fill="none" strokeLinecap="round" className="stroke-brand" />
            <text x={HEAD_X - 30} y={LINE_Y - 36} textAnchor="middle" className="fill-brand-strong font-narrow text-micro font-bold uppercase tracking-[0.1em] dark:fill-brand-soft">
              Coude
            </text>
          </g>
          <text x="150" y="176" className="fill-ink-3 font-narrow text-micro font-bold uppercase tracking-[0.12em] dark:fill-snow-3">
            Sens de marche →
          </text>
        </svg>
        <figcaption className="flex items-center justify-between gap-3 px-1 pt-3">
          <span className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 tabular-nums dark:text-snow-3">
            Temps {step + 1}/4 · en tête : {Object.entries(positions).find(([, p]) => p.pulling)?.[0]}
          </span>
          <button
            type="button"
            onClick={() => setPlaying(!playing)}
            aria-pressed={playing}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line px-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:border-ink dark:border-night-line dark:text-snow dark:hover:border-snow-3"
          >
            {playing ? <PauseIcon className="size-3.5" aria-hidden="true" /> : <PlayIcon className="size-3.5" aria-hidden="true" />}
            {playing ? 'Pause' : 'Lecture'}
          </button>
        </figcaption>
      </figure>

      <ol className="space-y-2 lg:col-span-5">
        {PACELINE_STEPS.map((s, i) => (
          <li key={s.title}>
            <button
              type="button"
              onClick={() => goTo(i)}
              aria-current={i === step ? 'step' : undefined}
              className={cn(
                'group w-full border-l-2 py-2.5 pl-4 pr-2 text-left transition-colors',
                i === step ? 'border-brand bg-paper-2/70 dark:bg-night-3/60' : 'border-line hover:border-ink-3 dark:border-night-line'
              )}
            >
              <span className="flex items-baseline gap-3">
                <span className={cn('font-wide text-2xl font-extrabold tabular-nums', i === step ? 'text-brand' : 'text-ink-3 dark:text-snow-3')}>
                  {i + 1}
                </span>
                <span className="font-semiwide text-base font-bold text-ink dark:text-snow">{s.title}</span>
              </span>
              <span className="mt-1 block pl-9 text-sm leading-relaxed text-ink-2 dark:text-snow-2">{s.summary}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
