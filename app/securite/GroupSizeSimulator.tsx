'use client';

import React, { useId, useMemo, useState } from 'react';
import { cn } from '@/app/utils/cn';
import { GROUP_SIZE, groupRegime, type GroupRegime } from './data';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

interface Rider {
  x: number;
  y: number;
  captain: boolean;
}

interface Formation {
  riders: Rider[];
  length: number;
  escorts: number[];
  /** x of the gap between two groups, when the group is split. */
  split: number | null;
}

const FRONT = 676;
const FILE_RIGHT = 150;
const FILE_LEFT = 124;
const CYCLE_PATH = 199;

/** Lays the riders out on the road plan for the regime that applies. Exported for tests. */
export function layoutFormation(size: number, regime: GroupRegime): Formation {
  if (regime === 'individuel') {
    const spacing = Math.min(40, 620 / size);
    return {
      riders: Array.from({ length: size }, (_, i) => ({ x: FRONT - i * spacing, y: CYCLE_PATH, captain: false })),
      length: Math.min(16, spacing * 0.7),
      escorts: [],
      split: null,
    };
  }

  const escorted = regime === 'groupe-encadre';
  const groups = regime === 'hors-cadre' ? [Math.ceil(size / 2), Math.floor(size / 2)] : [size];
  const columns = groups.reduce((sum, g) => sum + Math.ceil(g / 2), 0);
  const gap = groups.length > 1 ? 70 : 0;
  const head = escorted ? FRONT - 44 : FRONT;
  // The tail never runs into the lane labels on the left of the plan.
  const room = (escorted ? 452 : 506) - gap;
  const spacing = Math.min(26, room / columns);

  const riders: Rider[] = [];
  let x = head;
  let split: number | null = null;
  groups.forEach((count, g) => {
    if (g > 0) {
      split = x - gap / 2 + spacing / 2;
      x -= gap;
    }
    for (let i = 0; i < count; i += 1) {
      const col = Math.floor(i / 2);
      const left = i % 2 === 1;
      riders.push({
        x: x - col * spacing,
        y: left ? FILE_LEFT : FILE_RIGHT,
        // A road captain rides at the head, on the left file, and closes the group as its last
        // rider: with an odd count the last column holds a single rider, on the right file.
        captain: (left && col === 0) || i === count - 1,
      });
    }
    x -= Math.ceil(count / 2) * spacing;
  });

  return {
    riders,
    length: Math.max(5, Math.min(16, spacing * 0.72)),
    escorts: escorted ? [FRONT, x - 10] : [],
    split,
  };
}

const PRESETS = [8, 24, 80, 160];

/**
 * Art. 43bis on a slider: pick a group size and the road plan re-forms the
 * peloton (cycle path, two abreast, escorted, split) with the rules that apply.
 */
export default function GroupSizeSimulator(): React.ReactElement {
  const [size, setSize] = useState<number>(GROUP_SIZE.clubDefault);
  const inputId = useId();
  const rule = groupRegime(size);
  const formation = useMemo(() => layoutFormation(size, rule.regime), [size, rule.regime]);
  const captainsRequired = rule.regime === 'groupe-encadre';

  return (
    <div className="neatline bg-white p-5 [--nl:var(--color-ink)] dark:bg-night-2 dark:[--nl:var(--color-snow-3)] sm:p-7">
      <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-4 lg:col-span-4">
          <label htmlFor={inputId} className="block font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
            Taille du groupe
          </label>
          <p className="flex items-baseline gap-2">
            <output
              htmlFor={inputId}
              className="font-wide text-6xl font-extrabold leading-none tabular-nums text-ink dark:text-snow"
            >
              {size}
            </output>
            <span className="font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
              cyclistes
            </span>
          </p>
          <input
            id={inputId}
            type="range"
            min={GROUP_SIZE.min}
            max={GROUP_SIZE.max}
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            aria-valuetext={`${size} cyclistes, ${rule.headline}`}
            className="h-11 w-full cursor-pointer accent-brand"
          />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tailles types">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSize(preset)}
                aria-pressed={size === preset}
                className="min-h-10 rounded-md border border-line px-3 font-narrow text-xs font-bold tabular-nums text-ink-2 transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white dark:border-night-line dark:text-snow-2 dark:hover:border-snow-3 dark:aria-pressed:border-snow dark:aria-pressed:bg-snow dark:aria-pressed:text-night"
              >
                {preset}
              </button>
            ))}
          </div>

          <div aria-live="polite" className="space-y-2 border-t border-line pt-4 dark:border-night-line">
            <p className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-brand-strong dark:text-brand-soft">
              {rule.range}
            </p>
            <p className="font-semiwide text-lg font-bold text-ink dark:text-snow">{rule.headline}</p>
            <ul className="space-y-1.5 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              {rule.rules.map((line) => (
                <li key={line} className="flex gap-2">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 bg-brand" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* On phones the plan comes first, so it stays in sight while the slider moves. */}
        <figure className="order-first lg:order-none lg:col-span-8">
          <svg
            viewBox="0 0 720 230"
            className="h-auto w-full overflow-visible"
            role="img"
            aria-label={`Plan de route : ${rule.headline.toLowerCase()} pour ${size} cyclistes.`}
          >
            {/* Verges and road, printed in map inks */}
            <rect x="0" y="0" width="720" height="230" className="fill-bois/50 dark:fill-night-3" />
            <rect x="0" y="34" width="720" height="140" className="fill-paper-2 dark:fill-night" />
            <line x1="0" y1="36" x2="720" y2="36" strokeWidth="2" className="stroke-ink-3" />
            <line x1="0" y1="104" x2="720" y2="104" strokeWidth="2.5" strokeDasharray="22 14" className="stroke-ink-3" />
            <line x1="0" y1="172" x2="720" y2="172" strokeWidth="2" className="stroke-ink-3" />
            {/* Cycle path, separated by a kerb */}
            <rect x="0" y="188" width="720" height="22" className="fill-brand-tint dark:fill-brand/15" />
            <line x1="0" y1="188" x2="720" y2="188" strokeWidth="1" strokeDasharray="3 3" className="stroke-brand/60" />

            <g className="fill-ink-3 font-narrow text-micro font-bold uppercase tracking-[0.12em] dark:fill-snow-3">
              <text x="14" y="74">Bande opposée</text>
              <text x="14" y="98">Interdite au groupe</text>
              <text x="14" y="122">Bande de droite</text>
              <text x="14" y="204">Piste cyclable</text>
            </g>

            {/* Direction of travel */}
            <path d="M600 74h60m-8-6 8 6-8 6" strokeWidth="2" fill="none" className="stroke-ink-3" />

            {/* The right half of the road, highlighted when the group may use it */}
            <rect
              x="150"
              y="108"
              width="560"
              height="60"
              rx="3"
              strokeDasharray="5 4"
              className={cn(
                'fill-brand/5 stroke-brand transition-opacity duration-500 motion-reduce:transition-none',
                rule.regime === 'individuel' ? 'opacity-0' : 'opacity-100'
              )}
            />

            {formation.split !== null && (
              <g>
                <line x1={formation.split} y1="108" x2={formation.split} y2="168" strokeWidth="1.5" strokeDasharray="2 3" className="stroke-ink" />
                <text x={formation.split} y="186" textAnchor="middle" className="fill-ink font-narrow text-micro font-bold uppercase tracking-[0.1em] dark:fill-snow">
                  Scinder
                </text>
              </g>
            )}

            {formation.escorts.map((x, i) => (
              <g key={i} transform={`translate(${x} 137)`}>
                {/* The SVG transform places the car; the CSS stamp scales the inner group. */}
                <g className="stamp-in origin-center [transform-box:fill-box]">
                  <rect x="-14" y="-9" width="28" height="18" rx="3" className="fill-hydro" />
                  <text y="3.5" textAnchor="middle" className="fill-white font-narrow text-micro font-bold">
                    A51
                  </text>
                </g>
              </g>
            ))}

            {formation.riders.map((rider, i) => (
              <g
                key={i}
                style={{ '--x': `${rider.x}px`, '--y': `${rider.y}px` } as CSSVars}
                className="[translate:var(--x)_var(--y)] transition-[translate] duration-500 ease-(--ease-plot) motion-reduce:transition-none"
              >
                <rect
                  x={-formation.length / 2}
                  y="-3"
                  width={formation.length}
                  height="6"
                  rx="3"
                  className={rider.captain ? 'fill-brand' : 'fill-ink dark:fill-snow'}
                />
                {rider.captain && (
                  <circle
                    cy="-9"
                    r="4.5"
                    strokeWidth="1.5"
                    strokeDasharray={captainsRequired ? undefined : '2 2'}
                    className="fill-paper stroke-brand dark:fill-night"
                  />
                )}
              </g>
            ))}
          </svg>
          <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="h-1.5 w-4 rounded-xs bg-ink dark:bg-snow" /> Cycliste
            </span>
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="size-3 rounded-sm border-[1.5px] border-brand" /> Capitaine de route
              {captainsRequired ? ', obligatoire' : ', permis'}
            </span>
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-4 rounded-xs bg-hydro" /> Véhicule d’accompagnement
            </span>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
