'use client';

import React, { useEffect, useId, useImperativeHandle, useRef } from 'react';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import { pathOf, ROUTE } from '@/app/lib/brevet/course';
import { cn } from '@/app/utils/cn';
import { formatKm, formatMeters } from '@/app/utils/format';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

const line = 'fill-none [stroke-linecap:round] [stroke-linejoin:round] [vector-effect:non-scaling-stroke]';
/** The part of the sheet the loop needs, with room for the names of its villages, in %. */
const FRAME = { left: 20, right: 92.5, top: 37.5, bottom: 88 };
/** Side of each name, so that none covers its neighbour. */
const SIDE = ['left', 'right', 'left', 'below', 'below', 'below', 'below', 'below', 'below', 'below', 'above', 'left'] as const;
const W = 1000;
const H = 100;
const PROFILE = ROUTE.profileLine(0, ROUTE.totalKm, W, H, 240, 8);

export interface RideMapHandle {
  /** Puts the rider at `t`: 3 is control 3, 3.5 halfway to the next one. */
  ride: (t: number) => void;
}

/** Middle of the frame on one axis: the loop when it fits, else the rider, never past the ends of the loop. */
export function cameraOn(at: number, from: number, to: number, seen: number): number {
  if (to - from <= seen) return (from + to) / 2;
  return Math.min(Math.max(at, from + seen / 2), to - seen / 2);
}

/**
 * The loop on the club's sheet, and a rider on it. The rider is moved by hand (refs), not by React: it follows the
 * scroll of the logbook. Roads whose control is stamped are inked red; the road under the rider is highlighted.
 */
export const RideMap = React.forwardRef<
  RideMapHandle,
  { stamped: ReadonlySet<number>; arrived: boolean; current: number; className?: string }
>(function RideMap({ stamped, arrived, current, className }, ref) {
  const id = useId();
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const rider = useRef<HTMLSpanElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const reading = useRef<HTMLSpanElement>(null);
  const at = useRef(0);

  useImperativeHandle(ref, () => ({ ride: (t) => paint((at.current = t)) }));

  function paint(t: number): void {
    if (!frame.current || !sheet.current || !rider.current || !trail.current || !cursor.current || !reading.current) return;
    const { x, y, km, alt, line: share } = ROUTE.rideAt(t);
    const size = sheet.current.offsetWidth;
    const { clientWidth: w, clientHeight: h } = frame.current;
    if (size === 0) return;
    const cx = cameraOn(x, FRAME.left, FRAME.right, (w / size) * 100);
    // The loop is near the bottom of the sheet: a tall frame never shows its edge.
    const cy = Math.min(cameraOn(y, FRAME.top, FRAME.bottom, (h / size) * 100), 100 - (h / size) * 50);
    sheet.current.style.transform = `translate3d(${w / 2 - (cx * size) / 100}px, ${h / 2 - (cy * size) / 100}px, 0)`;
    rider.current.style.transform = `translate3d(${(x * size) / 100}px, ${(y * size) / 100}px, 0)`;
    trail.current.style.strokeDashoffset = String(1 - share);
    cursor.current.style.left = `${(km / ROUTE.totalKm) * 100}%`;
    cursor.current.style.top = `${PROFILE[Math.round((km / ROUTE.totalKm) * (PROFILE.length - 1))][1]}%`;
    reading.current.textContent = `Km ${formatKm(Math.round(km * 10) / 10) ?? '0'} · ${formatMeters(Math.round(alt))} m`;
  }

  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(() => paint(at.current));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const legs = ROUTE.legs.map((_, i) => i).filter((i) => (i === 11 ? arrived : stamped.has(i + 1)));
  return (
    <div className={cn('flex flex-col bg-(--map-paper)', className)}>
      <div ref={frame} className="@container-[size] relative min-h-0 flex-1 overflow-hidden [--sheet:max(136cqw,122cqh)] max-sm:[--sheet:270cqw]">
        <div
          ref={sheet}
          className="absolute left-0 top-0 aspect-square w-(--sheet) [transform:translate3d(calc(50cqw-var(--sheet)*0.56),calc(50cqh-var(--sheet)*0.6275),0)] will-change-transform"
        >
          <TerritoryMap
            labels={0}
            marker="none"
            preloaded={false}
            sheetClassName="inset-0 w-full"
            layersClassName="opacity-75 dark:opacity-65"
            underlay={
              <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
                <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                  <path ref={trail} d={ROUTE.coursePath()} pathLength={1} className="fill-none stroke-white [stroke-dasharray:1_1] [stroke-dashoffset:1]" strokeWidth={3} strokeLinejoin="round" />
                </mask>
                <path d={ROUTE.coursePath()} className={cn(line, 'stroke-(--map-paper)')} strokeWidth={9} />
                <g mask={`url(#${id})`}>
                  <path d={ROUTE.coursePath()} className={cn(line, 'stroke-jaune/80 dark:stroke-ambre/60')} strokeWidth={13} />
                </g>
                {legs.map((i) => (
                  <path key={i} d={ROUTE.legPath(i)} className={cn(line, 'stroke-brand-vif')} strokeWidth={4.5} />
                ))}
                {ROUTE.legs.map((_, i) => legs.includes(i) || (
                  <path key={i} d={ROUTE.legPath(i)} className={cn(line, 'stroke-ink dark:stroke-snow')} strokeWidth={1.75} strokeDasharray="1 6" />
                ))}
              </svg>
            }
          />
          {ROUTE.controls.slice(0, 12).map((c, i) => (
            <a
              key={c.name}
              href={i === 0 ? '#carnet' : `#controle-${i}`}
              tabIndex={-1}
              aria-hidden="true"
              className="group absolute left-(--x) top-(--y) flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
              style={{ '--x': `${c.x}%`, '--y': `${c.y}%` } as CSSVars}
            >
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded-sm border-2 font-narrow text-xs font-extrabold tabular-nums transition-transform duration-300 ease-plot',
                  stamped.has(i) || (i === 0 && arrived)
                    ? 'border-white bg-brand text-white dark:border-night'
                    : 'border-ink bg-white text-ink dark:border-snow-3 dark:bg-night-2 dark:text-snow',
                  i === current && 'scale-125'
                )}
              >
                {i === 0 ? '★' : i}
              </span>
              <span
                className={cn(
                  'map-label absolute whitespace-nowrap font-narrow text-(--map-label)',
                  i === current ? 'text-sm font-extrabold' : 'text-xs font-semibold',
                  SIDE[i] === 'left' && 'right-full',
                  SIDE[i] === 'right' && 'left-full',
                  SIDE[i] === 'below' && 'top-full -mt-1',
                  SIDE[i] === 'above' && 'bottom-full -mb-1'
                )}
              >
                {c.name}
              </span>
            </a>
          ))}
          <span ref={rider} className="pointer-events-none absolute left-0 top-0" aria-hidden="true">
            <Rider />
          </span>
        </div>
        <span
          ref={reading}
          aria-hidden="true"
          className="absolute left-3 top-3 border border-ink bg-white px-2 py-1 font-narrow text-xs font-bold tabular-nums text-ink dark:border-night-line-strong dark:bg-night-2 dark:text-snow"
        >
          Km 0
        </span>
      </div>
      <div className="relative h-12 shrink-0 border-t border-ink bg-white sm:h-20 dark:border-night-line-strong dark:bg-night-2" aria-hidden="true">
        <div className="absolute inset-x-3 inset-y-1.5 sm:inset-x-4 sm:inset-y-2.5">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <path d={`${pathOf(PROFILE)}L${W} ${H}L0 ${H}Z`} className="fill-bistre/15" />
            {legs.map((i) => {
              const [a, b] = [ROUTE.controls[i].km, ROUTE.controls[i + 1].km].map((km) => Math.round((km / ROUTE.totalKm) * (PROFILE.length - 1)));
              const part = PROFILE.slice(a, b + 1);
              return <path key={i} d={`${pathOf(part)}L${part.at(-1)![0]} ${H}L${part[0][0]} ${H}Z`} className="fill-brand-vif/25" />;
            })}
            <path d={pathOf(PROFILE)} className="fill-none stroke-bistre" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            {ROUTE.controls.map((c, i) => {
              const x = (c.km / ROUTE.totalKm) * W;
              return <path key={i} d={`M${x} ${H - 14}V${H}`} className="stroke-ink-3 dark:stroke-snow-3" strokeWidth={1} vectorEffect="non-scaling-stroke" />;
            })}
          </svg>
          <span ref={cursor} className="absolute left-0 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-vif dark:border-night" />
        </div>
      </div>
    </div>
  );
});

/** The rider: a wheel mark in route red, held above the road by its needle. */
function Rider(): React.ReactElement {
  return (
    <svg viewBox="0 0 44 54" className="absolute -left-[22px] -top-[52px] h-[54px] w-[44px]">
      <path d="M22 53 14 38h16Z" className="fill-brand-vif" />
      <circle cx="22" cy="21" r="20" className="fill-brand-vif stroke-white dark:stroke-night" strokeWidth="2" />
      <g className="fill-none stroke-white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="13.5" cy="26" r="5.5" />
        <circle cx="30.5" cy="26" r="5.5" />
        <path d="M13.5 26 18 18.5h8.5l4 7.5M18 18.5l4.5 7.5 4-7.5M26 15.5h3M16.5 16h3" />
        <path d="M19 15l4.5-4.5 3.5 4" />
      </g>
      <circle cx="26" cy="8" r="2.4" className="fill-white" />
    </svg>
  );
}
