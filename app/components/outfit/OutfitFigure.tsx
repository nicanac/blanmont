'use client';

import React, { useId } from 'react';
import { motion, MotionConfig } from 'motion/react';
import { cn } from '@/app/utils/cn';
import { BODY_ZONES, type BodyZone } from '@/app/lib/ride-outfit';

/**
 * The rider of the outfit guide, front view, drawn as a map legend: each body zone is an area
 * whose fill says how many layers cover it (bare paper, a bistre tint, then the map's hatching
 * and cross-hatching for dense areas), and a dashed hydro outline marks the waterproof shell.
 * On open the outline plots in and the zones fill head to feet (ease-plot); changing the
 * comfort setting re-dresses only the zones that changed. Still under reduced motion.
 */

const MIRROR = (d: string): string =>
  // Mirror a path drawn on the rider's right (viewer's left) around x = 60.
  d.replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${120 - Number(x)} ${y}`);

/** One shape per side where the zone is paired. Absolute commands only (M/L/Z, mirrored). */
const SIDE: Partial<Record<BodyZone, string>> = {
  bras: 'M42 41 L34 44 L28 73 L36 75 Z',
  'avant-bras': 'M28 73 L36 75 L32 104 L25 103 Z',
  cuisses: 'M44 98 L59 98 L58 140 L46 140 Z',
  genoux: 'M46 140 L58 140 L57.5 152 L46.5 152 Z',
  tibias: 'M46.5 152 L57.5 152 L56.5 186 L48 186 Z',
  pieds: 'M48 186 L56.5 186 L57 194 L42 194 L43 190 Z',
};

const CENTRE: Partial<Record<BodyZone, string>> = {
  cou: 'M55 33 L65 33 L65 39 L55 39 Z',
  torse: 'M42 41 Q60 35 78 41 L75.5 98 L44.5 98 Z',
};

function zonePath(zone: BodyZone): string {
  if (zone === 'tete') return 'M60 11 a11 11 0 1 1 -0.01 0 Z';
  if (zone === 'mains') {
    const hand = (cx: number): string => `M${cx} 104.5 a5.5 5.5 0 1 1 -0.01 0 Z`;
    return `${hand(28.5)} ${hand(91.5)}`;
  }
  const side = SIDE[zone];
  if (side) return `${side} ${MIRROR(side)}`;
  return CENTRE[zone] ?? '';
}

const HELMET = 'M47.5 21 Q48 8.5 60 8 Q72 8.5 72.5 21 L69 19.5 L51 19.5 Z';

interface OutfitFigureProps {
  coverage: Record<BodyZone, number>;
  shell: BodyZone[];
  className?: string;
  /** Accessible summary of the outfit (the figure is otherwise decorative). */
  label?: string;
}

const levelClass = (layers: number, hatch: string, cross: string): { fill?: string; className: string } => {
  if (layers <= 0) return { className: 'fill-paper dark:fill-night-3' };
  if (layers === 1) return { className: 'fill-bistre/20 dark:fill-bistre-soft/25' };
  if (layers === 2) return { fill: `url(#${hatch})`, className: '' };
  return { fill: `url(#${cross})`, className: '' };
};

export function OutfitFigure({ coverage, shell, className, label }: OutfitFigureProps): React.ReactElement {
  const uid = useId().replace(/:/g, '');
  const hatch = `outfit-hatch-${uid}`;
  const cross = `outfit-cross-${uid}`;
  const plot = [0.22, 1, 0.36, 1] as const;

  return (
    <MotionConfig reducedMotion="user">
      <svg
        viewBox="0 0 120 200"
        className={cn('h-auto w-full text-ink-2 dark:text-snow-2', className)}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        focusable="false"
      >
        <defs>
          {/* Map hatching: 45° bistre lines over a tint, then the cross-hatch for thick layers. */}
          <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="4" height="4" className="fill-bistre/30 dark:fill-bistre-soft/30" />
            <line x1="0" y1="0" x2="0" y2="4" strokeWidth="1.4" className="stroke-bistre dark:stroke-bistre-soft" />
          </pattern>
          <pattern id={cross} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="4" height="4" className="fill-bistre/45 dark:fill-bistre-soft/40" />
            <line x1="0" y1="0" x2="0" y2="4" strokeWidth="1.4" className="stroke-bistre-ink dark:stroke-bistre-soft" />
            <line x1="0" y1="0" x2="4" y2="0" strokeWidth="1.4" className="stroke-bistre-ink dark:stroke-bistre-soft" />
          </pattern>
        </defs>

        {/* Zone fills: keyed on the layer count so a changed zone fills again. */}
        {BODY_ZONES.map((zone, i) => {
          const level = levelClass(coverage[zone] ?? 0, hatch, cross);
          return (
            <motion.path
              key={`${zone}-${Math.min(coverage[zone] ?? 0, 3)}`}
              d={zonePath(zone)}
              fill={level.fill}
              className={level.className}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, delay: 0.25 + i * 0.07, ease: plot }}
            />
          );
        })}

        {/* Outline: one hairline, plotted in once. */}
        {BODY_ZONES.map((zone, i) => (
          <motion.path
            key={`outline-${zone}`}
            d={zonePath(zone)}
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, delay: i * 0.05, ease: plot }}
          />
        ))}

        {/* The helmet is never optional. */}
        <motion.path
          d={HELMET}
          className="fill-ink dark:fill-snow"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15, ease: [0.2, 0.9, 0.3, 1] }}
        />

        {/* Waterproof shell: dashed hydro contour around the zones it covers. */}
        {shell.map((zone) => (
          <motion.path
            key={`shell-${zone}`}
            d={zonePath(zone)}
            fill="none"
            strokeWidth={1.6}
            strokeDasharray="3 2.5"
            className="stroke-hydro dark:stroke-hydro-soft"
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 1, ease: [0.2, 0.9, 0.3, 1] }}
          />
        ))}
      </svg>
    </MotionConfig>
  );
}

/** Legend keys of the figure, drawn with the same fills. */
export function OutfitFigureKey({ className }: { className?: string }): React.ReactElement {
  const uid = useId().replace(/:/g, '');
  const keys = [
    { layers: 0, text: 'Peau' },
    { layers: 1, text: '1 couche' },
    { layers: 2, text: 'Isolant' },
    { layers: 3, text: 'Très isolant' },
  ];
  return (
    <ul className={cn('flex flex-wrap gap-x-3 gap-y-1 font-narrow text-legend uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3', className)}>
      {keys.map((k) => {
        const level = levelClass(k.layers, `key-hatch-${uid}`, `key-cross-${uid}`);
        return (
          <li key={k.layers} className="inline-flex items-center gap-1.5">
            <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true" focusable="false">
              <defs>
                <pattern id={`key-hatch-${uid}`} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="3" height="3" className="fill-bistre/30 dark:fill-bistre-soft/30" />
                  <line x1="0" y1="0" x2="0" y2="3" strokeWidth="1.2" className="stroke-bistre dark:stroke-bistre-soft" />
                </pattern>
                <pattern id={`key-cross-${uid}`} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="3" height="3" className="fill-bistre/45 dark:fill-bistre-soft/40" />
                  <line x1="0" y1="0" x2="0" y2="3" strokeWidth="1.2" className="stroke-bistre-ink dark:stroke-bistre-soft" />
                  <line x1="0" y1="0" x2="3" y2="0" strokeWidth="1.2" className="stroke-bistre-ink dark:stroke-bistre-soft" />
                </pattern>
              </defs>
              <rect x="0.5" y="0.5" width="11" height="11" rx="1" fill={level.fill} className={cn(level.className, 'stroke-current')} strokeWidth="1" />
            </svg>
            {k.text}
          </li>
        );
      })}
      <li className="inline-flex items-center gap-1.5">
        <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true" focusable="false">
          <rect x="1" y="1" width="10" height="10" rx="1" fill="none" strokeWidth="1.4" strokeDasharray="2.5 2" className="stroke-hydro dark:stroke-hydro-soft" />
        </svg>
        Imperméable
      </li>
    </ul>
  );
}
