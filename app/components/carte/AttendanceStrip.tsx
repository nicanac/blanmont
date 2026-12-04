import React from 'react';
import { parseDateInfo } from '@/app/lib/carreVert';
import { cn } from '@/app/utils/cn';

/**
 * Season attendance strip: one tick per club ride of the season, filled when the member
 * was there. Shared by the admin statistics table and the member drawer of /leaderboard.
 */

/** ISO dates a member rode, from the leaderboard's display dates ("3/1/2026") or ISO dates. */
export function attendedIsoDates(dates: string[]): Set<string> {
  const set = new Set<string>();
  for (const d of dates) {
    const info = parseDateInfo(d);
    if (info) set.add(info.isoDate);
  }
  return set;
}

/** Sorted ISO dates of every ride of `year` that at least one member attended. */
export function seasonRideDates(memberDates: ReadonlyArray<ReadonlyArray<string>>, year: number): string[] {
  const set = new Set<string>();
  for (const dates of memberDates) {
    for (const d of dates) {
      const info = parseDateInfo(d);
      if (info && info.year === year) set.add(info.isoDate);
    }
  }
  return [...set].sort();
}

const SIZES = {
  // Table cell: fixed 3px ticks.
  sm: { strip: 'h-3', tick: 'w-[3px]' },
  // Drawer: ticks share the full width, capped so a short season stays a strip.
  md: { strip: 'h-6 w-full', tick: 'min-w-[2px] max-w-2 flex-1' },
} as const;

export function AttendanceStrip({
  rideDates,
  dates,
  size = 'sm',
}: {
  rideDates: string[];
  dates: string[];
  size?: keyof typeof SIZES;
}): React.ReactElement {
  const attended = attendedIsoDates(dates);
  const present = rideDates.filter((d) => attended.has(d)).length;
  const dim = SIZES[size];
  return (
    <span
      role="img"
      aria-label={`Présent à ${present} sortie${present > 1 ? 's' : ''} sur ${rideDates.length}`}
      className={cn('flex items-stretch gap-px', dim.strip)}
    >
      {rideDates.map((d) => (
        <span
          key={d}
          className={cn('rounded-[1px]', dim.tick, attended.has(d) ? 'bg-vert' : 'bg-line dark:bg-night-line')}
        />
      ))}
    </span>
  );
}
