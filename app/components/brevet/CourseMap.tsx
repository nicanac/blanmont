'use client';

import React, { useId } from 'react';
import TerritoryMap from '@/app/components/carte/TerritoryMap';
import { ROUTE, type Route } from '@/app/lib/brevet/course';
import { cn } from '@/app/utils/cn';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

/** A line that keeps its width whatever the size of the sheet. */
const line = 'fill-none [stroke-linecap:round] [stroke-linejoin:round] [vector-effect:non-scaling-stroke]';

/**
 * The course on the club's map sheet: the whole loop as a pencil line, the road already ridden in route red, and on
 * request one leg being plotted. `focus` is the point of the sheet at the centre of the frame, `zoom` the CSS length
 * of the sheet's edge. The frame must be `relative` with a size of its own.
 */
export function CourseMap({
  route = ROUTE,
  ridden = 0,
  leg,
  focus,
  zoom,
  labels = 0,
  children,
  className,
}: {
  route?: Route;
  /** Legs already ridden, from Blanmont. */
  ridden?: number;
  /** Leg drawn in front of the reader, from control `leg` to the next one. */
  leg?: number;
  focus: { x: number; y: number };
  zoom: string;
  labels?: 0 | 1 | 2 | 3;
  children?: React.ReactNode;
  className?: string;
}): React.ReactElement {
  const id = useId();
  return (
    <div
      className={cn('@container-[size] absolute inset-0 overflow-hidden', className)}
      style={{ '--sheet': zoom, '--fx': String(focus.x / 100), '--fy': String(focus.y / 100) } as CSSVars}
    >
      <TerritoryMap
        labels={labels}
        marker="none"
        preloaded={false}
        sheetClassName="w-(--sheet) left-[calc(50%-var(--sheet)*var(--fx))] top-[calc(50%-var(--sheet)*var(--fy))]"
        layersClassName="opacity-80 dark:opacity-70"
        underlay={
          <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible">
            <path d={route.coursePath()} className={cn(line, 'stroke-(--map-paper)')} strokeWidth={9} />
            <path d={route.coursePath()} className={cn(line, 'stroke-ink dark:stroke-snow')} strokeWidth={2} strokeDasharray="1 7" />
            {ridden > 0 && (
              <>
                <path d={route.coursePath(0, ridden)} className={cn(line, 'stroke-brand-vif/25')} strokeWidth={13} />
                <path d={route.coursePath(0, ridden)} className={cn(line, 'stroke-brand-vif')} strokeWidth={4.5} />
              </>
            )}
            {leg !== undefined && (
              <>
                {/* The line keeps its width, so its dashes cannot be measured in sheet units: a mask is plotted instead. */}
                <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                  <path
                    d={route.legPath(leg)}
                    pathLength={1}
                    className="brevet-plot fill-none stroke-white"
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </mask>
                <g mask={`url(#${id})`}>
                  <path d={route.legPath(leg)} className={cn(line, 'stroke-brand-vif/25')} strokeWidth={14} />
                  <path d={route.legPath(leg)} className={cn(line, 'stroke-brand-vif')} strokeWidth={5} />
                </g>
              </>
            )}
          </svg>
        }
      />
      <div
        className="absolute left-[calc(50%-var(--sheet)*var(--fx))] top-[calc(50%-var(--sheet)*var(--fy))] aspect-square w-(--sheet)"
      >
        {children}
      </div>
    </div>
  );
}

/** A control post on the sheet: child of `CourseMap`. */
export function ControlPost({
  route = ROUTE,
  control,
  state,
  label = 'always',
  children,
}: {
  route?: Route;
  control: number;
  state: 'done' | 'next' | 'todo';
  label?: 'always' | 'wide' | 'never';
  children?: React.ReactNode;
}): React.ReactElement {
  const { x, y, name } = route.controls[control];
  return (
    <span
      className="absolute left-(--x) top-(--y) flex -translate-x-1/2 -translate-y-1/2 items-center"
      style={{ '--x': `${x}%`, '--y': `${y}%` } as CSSVars}
    >
      <span
        className={cn(
          'relative flex size-7 items-center justify-center rounded-sm border-2 font-narrow text-xs font-extrabold tabular-nums',
          state === 'done' && 'border-white bg-brand text-white dark:border-night',
          state === 'next' && 'border-brand bg-white text-brand-strong dark:bg-night-2 dark:text-brand-soft',
          state === 'todo' && 'border-ink bg-white text-ink dark:border-snow-3 dark:bg-night-2 dark:text-snow'
        )}
      >
        {state === 'next' && <span className="pulse-ring absolute -inset-1 rounded-sm border-2 border-brand" aria-hidden="true" />}
        {children ?? control}
      </span>
      {label !== 'never' && (
        <span
          className={cn(
            'map-label absolute left-full ml-1.5 whitespace-nowrap font-narrow text-xs font-bold text-(--map-label)',
            label === 'wide' && 'hidden sm:block'
          )}
        >
          {name}
        </span>
      )}
    </span>
  );
}
