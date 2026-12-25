'use client';

import React from 'react';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import { COMMITTEE_CATALOGUE, committeeCardOf, PETALS, petalOf, type CommitteeCard, type Petal, type PetalId } from '@/app/lib/comite/catalogue';
import { cn } from '@/app/utils/cn';
import { formatKm } from '@/app/utils/format';
import { diplomaLine as line } from '../Diploma';
import { PETAL_FILL, PETAL_STROKE } from './CloverMap';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

interface View {
  x: number;
  y: number;
  zoom: number;
}
/** Where the camera stands: over the whole clover, or over one petal. In % of the sheet. */
export const WHOLE: View = { x: 54, y: 57, zoom: 1 };
export function viewOf({ route }: Pick<Petal, 'route'>): View {
  const points = route.legs.flat();
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // The clover is 68 × 54 of the sheet and fills the frame: a petal is brought to nearly the same size.
  const zoom = Math.min(2.4, Math.max(1, Math.min(54 / (right - left), 46 / (bottom - top))));
  return { x: (left + right) / 2, y: (top + bottom) / 2, zoom: Math.round(zoom * 100) / 100 };
}

/** Where the name of a petal is written, inside its loop. */
const TITLE_AT: Partial<Record<PetalId, { x: number; y: number }>> = {
  sorties: { x: 43.5, y: 41 },
  membres: { x: 73, y: 53.5 },
  tresorerie: { x: 70, y: 62 },
  vitrine: { x: 45.5, y: 71.5 },
  maison: { x: 34.5, y: 55.5 },
};

/**
 * The clover on the club's sheet, beside the logbook: from above first, then the camera flies to the petal being read
 * and shows its villages. A road whose stage is stamped is inked wide, the others are thin; a petal that the officer's
 * rights do not open stays in pencil.
 */
export function PetalMap({
  cards,
  stamped,
  here,
  className,
}: {
  cards: readonly CommitteeCard[];
  stamped: ReadonlySet<string>;
  /** Mission being read, null for the whole clover. */
  here: string | null;
  className?: string;
}): React.ReactElement {
  const current = here ? committeeCardOf(here) : undefined;
  const petal = current && petalOf(current.petal);
  const { x, y, zoom } = petal ? viewOf(petal) : WHOLE;
  const mine = new Set(cards.map((m) => m.petal));
  const village = petal && current ? petal.route.controls[current.control] : null;
  return (
    <div className={cn('@container-[size] relative overflow-hidden bg-(--map-paper)', className)}>
      <div
        className="absolute left-1/2 top-1/2 aspect-square w-(--sheet) origin-top-left transition-transform duration-1000 ease-plot [--sheet:max(108.7cqw,116.3cqh,min(139cqw,166cqh))] [transform:translate(calc(var(--x)*var(--zoom)*-1%),calc(var(--y)*var(--zoom)*-1%))_scale(var(--zoom))] motion-reduce:transition-none"
        style={{ '--x': String(x), '--y': String(y), '--zoom': String(zoom) } as CSSVars}
        aria-hidden="true"
      >
        <TerritoryMap
          labels={0}
          marker="none"
          preloaded={false}
          sheetClassName="inset-0 w-full"
          layersClassName="opacity-75 dark:opacity-60"
          underlay={
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
              {PETALS.map((p) => (
                <path key={p.id} d={p.route.coursePath()} className={cn(line, 'stroke-(--map-paper)')} strokeWidth={8} />
              ))}
              {PETALS.map((p) =>
                mine.has(p.id) ? (
                  <g key={p.id} className={cn('transition-opacity duration-700 motion-reduce:transition-none', petal && petal.id !== p.id && 'opacity-35')}>
                    <path d={p.route.coursePath()} className={cn(line, PETAL_STROKE[p.id])} strokeWidth={2} />
                    {p.route.legs.map((_, leg) => {
                      const id = missionAt(p.id, leg + 1);
                      return id && stamped.has(id) ? <path key={leg} d={p.route.legPath(leg)} className={cn(line, PETAL_STROKE[p.id])} strokeWidth={6} /> : null;
                    })}
                  </g>
                ) : (
                  <path key={p.id} d={p.route.coursePath()} className={cn(line, 'stroke-ink-3 dark:stroke-snow-3')} strokeWidth={1.5} strokeDasharray="1 6" />
                )
              )}
            </svg>
          }
        />
        {cards.map((m) => (
          <Post key={m.id} card={m} stamped={stamped.has(m.id)} near={petal?.id === m.petal} here={m.id === here} side={sideOf(petalOf(m.petal), m.control)} />
        ))}
        <Pin x={50} y={51}>
          <span className="flex size-6 items-center justify-center rounded-sm border-2 border-white bg-ink text-xs text-snow dark:border-night dark:bg-snow dark:text-ink">★</span>
        </Pin>
        {PETALS.map((p) => {
          const spot = TITLE_AT[p.id];
          return (
            spot && (
              <Pin key={p.id} x={spot.x} y={spot.y} className={cn('transition-opacity duration-500', petal && 'opacity-0')}>
                <span className={cn('flex items-center gap-1.5 whitespace-nowrap border bg-white px-2 py-1 font-semiwide text-xs font-extrabold sm:text-sm dark:bg-night-2', mine.has(p.id) ? 'border-ink text-ink dark:border-night-line-strong dark:text-snow' : 'border-dashed border-line-strong text-ink-3 dark:border-night-line-strong dark:text-snow-3')}>
                  <span className={cn('size-2 shrink-0', mine.has(p.id) ? PETAL_FILL[p.id] : 'bg-line-strong dark:bg-night-line-strong')} />
                  {p.title}
                </span>
              </Pin>
            )
          );
        })}
      </div>
      {current && village && (
        <p aria-hidden="true" className="absolute left-3 top-3 max-w-[calc(100%-1.5rem)] truncate border border-ink bg-white px-2 py-1 font-narrow text-xs font-bold tabular-nums text-ink dark:border-night-line-strong dark:bg-night-2 dark:text-snow">
          {village.name} · km {formatKm(village.km)}
        </p>
      )}
    </div>
  );
}

type Side = 'left' | 'right' | 'above' | 'below';
const SIDES: Record<Side, string> = { left: 'right-full mr-2', right: 'left-full ml-2', above: 'bottom-full mb-1', below: 'top-full mt-1' };
/** The side of a village where its name covers no other post: away from the loop when it can. */
export function sideOf(petal: Petal, control: number): Side {
  const { x, y } = petal.route.controls[control];
  const others = petal.route.controls.filter((_, i) => i !== control && i > 0 && i < petal.route.controls.length - 1);
  const taken = (from: number, to: number): boolean => others.some((o) => o.x - x > from && o.x - x < to && Math.abs(o.y - y) < 2.5);
  const outward: Side[] = x < viewOf(petal).x ? ['left', 'right'] : ['right', 'left'];
  return outward.find((side) => (side === 'left' ? !taken(-12, 0) : !taken(0, 12) && x < 84)) ?? (others.some((o) => Math.abs(o.x - x) < 6 && o.y > y && o.y - y < 6) ? 'above' : 'below');
}

const missionAt = (petal: PetalId, control: number): string | undefined => COMMITTEE_CATALOGUE.find((m) => m.petal === petal && m.control === control)?.id;

/** Something that keeps its size while the sheet under it grows. */
function Pin({ x, y, className, children }: { x: number; y: number; className?: string; children: React.ReactNode }): React.ReactElement {
  return (
    <span
      className={cn('absolute left-(--px) top-(--py) flex', className)}
      style={{ '--px': `${x}%`, '--py': `${y}%` } as CSSVars}
    >
      <span className="flex origin-center transition-transform duration-1000 ease-plot [transform:translate(-50%,-50%)_scale(calc(1/var(--zoom)))] motion-reduce:transition-none">{children}</span>
    </span>
  );
}

function Post({ card, stamped, near, here, side }: { card: CommitteeCard; stamped: boolean; near: boolean; here: boolean; side: Side }): React.ReactElement {
  const { x, y, name } = petalOf(card.petal).route.controls[card.control];
  return (
    <Pin x={x} y={y} className={near ? 'z-10' : undefined}>
      <span className="relative flex items-center justify-center">
        <span
          className={cn(
            'flex items-center justify-center rounded-sm border-2 font-narrow text-xs font-extrabold tabular-nums transition-all duration-300 ease-plot',
            near ? 'size-7' : 'size-3',
            stamped ? cn('border-white text-white dark:border-night dark:text-ink', PETAL_FILL[card.petal]) : 'border-ink bg-white text-ink dark:border-snow-3 dark:bg-night-2 dark:text-snow',
            here && 'scale-125'
          )}
        >
          {near && card.control}
        </span>
        {near && (
          <span className={cn('map-label absolute whitespace-nowrap font-narrow text-(--map-label)', here ? 'text-sm font-extrabold' : 'text-xs font-semibold', SIDES[side])}>{name}</span>
        )}
      </span>
    </Pin>
  );
}
