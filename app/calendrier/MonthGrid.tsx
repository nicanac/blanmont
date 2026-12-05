'use client';

import type { ReactElement } from 'react';
import { UserGroupIcon } from '@heroicons/react/24/outline';
import type { CalendarEvent } from '../types';
import type { CalendarAttendee } from '../lib/poll-attendance';
import { cn } from '../utils/cn';
import { formatDistances } from '../utils/format';
import { WEEKDAY_NAMES, monthCells } from './calendar-helpers';

/**
 * Month grid of /calendrier: seven Monday-first columns, the neighbouring months' days dimmed,
 * each ride a button that opens its sheet.
 */
export default function MonthGrid({
  year,
  month,
  monthEvents,
  todayStr,
  attendanceMap,
  onSelectEvent,
}: {
  year: number;
  month: number;
  /** Rides of the month shown, already filtered. */
  monthEvents: CalendarEvent[];
  todayStr: string;
  attendanceMap: Record<string, CalendarAttendee[]>;
  onSelectEvent: (event: CalendarEvent) => void;
}): ReactElement {
  const allCalendarDays = monthCells(year, month);
  return (
    <div className="rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 overflow-hidden">
      {/* Weekday Header Row */}
      <div className="grid grid-cols-7 border-b border-line dark:border-night-line bg-paper-2 dark:bg-night-3 text-center text-xs font-bold uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3">
        {WEEKDAY_NAMES.map((wd, i) => (
          <div
            key={i}
            className={cn(
              'py-2 sm:py-3 border-r border-line dark:border-night-line last:border-r-0',
              wd.isWeekend ? 'text-brand-strong dark:text-brand-soft bg-paper-2 dark:bg-night-3' : ''
            )}
          >
            <span className="hidden sm:inline">{wd.full}</span>
            <span className="sm:hidden">{wd.short}</span>
          </div>
        ))}
      </div>

      {/* Month Calendar Grid (7 columns) */}
      <div className="grid grid-cols-7 divide-x divide-y divide-line dark:divide-night-line">
        {allCalendarDays.map((cell, idx) => {
          const dayEvents = cell.currentMonth
            ? monthEvents.filter((e) => e.isoDate === cell.dateStr)
            : [];
          const isToday = cell.dateStr === todayStr;

          return (
            <div
              key={idx}
              className={cn(
                'min-h-[85px] sm:min-h-[135px] p-1 sm:p-2.5 transition-colors flex flex-col justify-between',
                cell.currentMonth
                  ? cell.isWeekend
                    ? 'bg-paper dark:bg-night-2/90'
                    : 'bg-white dark:bg-night-2'
                  : 'bg-paper/60 dark:bg-night/50 opacity-40 select-none'
              )}
            >
              {/* Day number header */}
              <div className="flex items-center justify-between mb-1 sm:mb-1.5">
                <span
                  className={cn(
                    'text-xs font-bold tabular-nums inline-flex items-center justify-center',
                    isToday
                      ? 'h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-brand text-white text-xs'
                      : cell.isWeekend
                      ? 'text-ink dark:text-white'
                      : 'text-ink-3 dark:text-snow-3'
                  )}
                >
                  {cell.day}
                </span>

                {dayEvents.length > 0 && (
                  <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                )}
              </div>

              {/* Event Cards inside cell */}
              <div className="space-y-1 sm:space-y-1.5 flex-1">
                {dayEvents.map((event) => {
                  const attendees = attendanceMap[event.id] || [];
                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => onSelectEvent(event)}
                      aria-label={`Détails de la sortie ${event.location} à ${event.departure}`}
                      className="w-full text-left rounded p-2 sm:p-1.5 min-h-[44px] sm:min-h-0 bg-paper-2 dark:bg-night-3 text-ink dark:text-white border border-line dark:border-night-line hover:bg-brand hover:text-white hover:border-brand transition-colors group/ev flex flex-col justify-center focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs sm:text-xs truncate leading-tight">
                          {event.location}
                        </span>
                        {event.departure && (
                          <span className="hidden sm:inline text-xs font-semibold tabular-nums opacity-90 shrink-0">
                            {event.departure}
                          </span>
                        )}
                      </div>

                      {event.distances && (
                        <p className="text-xs sm:text-xs opacity-80 truncate mt-0.5 tabular-nums">
                          {formatDistances(event.distances)}
                        </p>
                      )}

                      {attendees.length > 0 && (
                        <div className="mt-0.5 sm:mt-1 flex items-center gap-1 text-xs sm:text-xs text-vert dark:text-vert-vif">
                          <UserGroupIcon className="h-3 w-3 shrink-0" />
                          <span className="tabular-nums">{attendees.length}</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
