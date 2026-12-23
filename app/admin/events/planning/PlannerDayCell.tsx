'use client';

import React from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import { groupInitial, groupTone, longDayLabel, type PlannerDay, type PlannerLayout, type PlannerTone } from './year-planner';

/** Fill of a ride mark per group ink; white letters pass AA on every fill (bistre uses its ink shade). */
export const TONE_MARK_CLASS: Record<PlannerTone, string> = {
  brand: 'bg-brand text-white',
  bistre: 'bg-bistre-ink text-white',
  vert: 'bg-vert text-white',
  hydro: 'bg-hydro text-white',
  ink: 'bg-ink-2 text-white dark:bg-snow-2 dark:text-night',
};

/** Accessible name of a day: « samedi 14 mars 2027, 1 sortie : Ottignies, Blanmont, 08:30 ». */
export function dayAccessibleName(day: PlannerDay): string {
  const label = longDayLabel(day.iso);
  const note = `${day.holiday ? `, jour férié : ${day.holiday}` : ''}${day.isToday ? ", aujourd'hui" : ''}`;
  if (day.events.length === 0) return `${label}, aucune sortie${note}`;
  const rides = day.events
    .map((e) => [e.location || 'Lieu à préciser', e.group || 'Blanmont', e.departure].filter(Boolean).join(', '))
    .join(' ; ');
  const count = day.events.length > 1 ? `${day.events.length} sorties` : '1 sortie';
  return `${label}, ${count} : ${rides}${note}`;
}

interface PlannerDayCellProps {
  day: PlannerDay;
  layout: PlannerLayout;
  /** The grid's single tab stop (roving tabindex). */
  isActive: boolean;
  cellRef: (node: HTMLDivElement | null) => void;
  onOpen: (iso: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>, iso: string, layout: PlannerLayout) => void;
  onFocusDay: (iso: string) => void;
  /** Right click, long press, Shift+F10 or the menu key: opens the day's menu (copy, paste). */
  onContextMenu: (event: React.MouseEvent<HTMLDivElement>, iso: string) => void;
  /** This day is the one in the clipboard: drawn with a dashed neatline, like a copied spreadsheet cell. */
  isCopied?: boolean;
  /** Rides are being pasted on this day. */
  isBusy?: boolean;
}

/**
 * One day of the planner: its number, then a mark per ride carrying the group's letter (and the
 * count when several rides share the day). A click, Enter or Space opens the day sheet; a right
 * click opens its copy/paste menu.
 */
export default function PlannerDayCell({
  day,
  layout,
  isActive,
  cellRef,
  onOpen,
  onKeyDown,
  onFocusDay,
  onContextMenu,
  isCopied = false,
  isBusy = false,
}: PlannerDayCellProps): React.ReactElement {
  const first = day.events[0];
  const linear = layout === 'linear';

  return (
    <div
      ref={cellRef}
      role="gridcell"
      tabIndex={isActive ? 0 : -1}
      title={day.holiday}
      data-iso={day.iso}
      data-copied={isCopied ? '' : undefined}
      aria-busy={isBusy || undefined}
      onContextMenu={(e) => onContextMenu(e, day.iso)}
      onClick={() => onOpen(day.iso)}
      onFocus={() => onFocusDay(day.iso)}
      onKeyDown={(e) => onKeyDown(e, day.iso, layout)}
      className={cn(
        'group/day relative flex cursor-pointer select-none flex-col justify-between border-line p-0.5 transition-colors duration-150 dark:border-night-line',
        'hover:bg-brand-tint focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand dark:hover:bg-night-line',
        linear ? 'h-12 min-w-0 border-l' : 'min-h-12 rounded-xs border',
        isCopied && 'outline-1 -outline-offset-2 outline-dashed outline-brand dark:outline-brand-soft',
        isBusy && 'animate-pulse motion-reduce:animate-none',
        day.holiday
          ? 'bg-ambre/15 dark:bg-ambre/20'
          : day.isWeekend
            ? 'bg-paper-2 dark:bg-night-3'
            : 'bg-white dark:bg-night-2',
      )}
    >
      {/* The name of the cell; what is printed below is its short form. */}
      <span className="sr-only">{dayAccessibleName(day)}</span>
      <span
        aria-hidden="true"
        className={cn(
          'self-start px-0.5 font-narrow text-legend font-bold leading-4 tabular-nums',
          day.isToday
            ? 'rounded-xs bg-ink text-white dark:bg-snow dark:text-night'
            : day.holiday
              ? 'text-ambre-ink dark:text-ambre'
              : day.isPast
                ? 'text-ink-3 dark:text-snow-3'
                : 'text-ink-2 dark:text-snow-2',
        )}
      >
        {day.day}
      </span>

      {day.holiday ? (
        // Corner tick of the sheet: the holiday's mark; its name is in the accessible name and the list below.
        <span aria-hidden="true" className="absolute right-0 top-0 size-2 rounded-bl-xs bg-ambre" />
      ) : null}

      {first ? (
        <span
          aria-hidden="true"
          className={cn(
            'flex h-5 items-center justify-center gap-px rounded-xs font-narrow text-legend font-bold uppercase leading-none tabular-nums',
            TONE_MARK_CLASS[groupTone(first.group)],
            day.isPast && 'opacity-70',
          )}
        >
          {groupInitial(first.group)}
          {day.events.length > 1 ? <span>{day.events.length}</span> : null}
        </span>
      ) : day.isPast ? null : (
        // Empty day to come: a « + » answers the pointer, so the click target reads as « add ».
        <PlusIcon
          aria-hidden="true"
          className="mx-auto h-4 w-4 text-brand-strong opacity-0 transition-opacity duration-150 group-hover/day:opacity-100 group-focus-visible/day:opacity-100 dark:text-brand-soft"
        />
      )}
    </div>
  );
}
