'use client';

import React from 'react';
import GpxLink from '@/app/components/ui/GpxLink';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import { PACE_GROUPS, type PaceGroupCode } from '@/app/constants/cycling';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { traceForGroup } from '@/app/lib/poll-traces';
import { traceDownloadLabel, type RideTraceLink } from '@/app/lib/ride-traces';

interface CoverGroupsProps {
  /** The ride's download links (`rideTraceLinks`); a link labelled for a group prints in its row. */
  traces: RideTraceLink[];
  /** Riders announced per group in the open poll; leave out when there is no open poll. */
  counts?: Partial<Record<PaceGroupCode, number>>;
}

/**
 * The groups of the cover, one line each: road symbol, name, pace, then — as on the poll
 * page — how many riders announced themselves and the group's GPX link. Both sit at the
 * end of the line, in fixed columns, so the figures line up from one group to the next.
 */
export default function CoverGroups({ traces, counts }: CoverGroupsProps): React.ReactElement {
  const { label, fullName } = useGroupLabels();
  const labelled = traces.map((t) => ({ ...t, label: t.title }));
  const rows = PACE_GROUPS.map((g) => ({
    group: g,
    // Same matching as the poll page: the group's name ("GR1"), its long name or its code.
    trace: traceForGroup(labelled, [fullName(g.id), label(g.id), g.id]),
  }));
  const hasTraceColumn = rows.some((r) => r.trace);

  return (
    <ul aria-labelledby="cover-groups">
      {rows.map(({ group: g, trace }) => {
        const count = counts?.[g.id] ?? 0;
        return (
          <li
            key={g.id}
            className="flex min-h-11 items-center gap-2 border-b border-line last:border-b-0 sm:gap-3.5 lg:min-h-10 dark:border-night-line"
          >
            <RoadSwatch group={g.id} className="w-8" />
            <span className="min-w-12 font-bold text-ink dark:text-snow">
              {label(g.id)}
            </span>
            <span className="text-sm tabular-nums text-ink-3 dark:text-snow-3">{g.speed}</span>
            {counts && (
              <span className="ml-auto whitespace-nowrap text-right font-narrow text-sm text-ink-3 dark:text-snow-3">
                <strong
                  className={
                    count > 0
                      ? 'font-extrabold tabular-nums text-ink dark:text-snow'
                      : 'font-bold tabular-nums'
                  }
                >
                  {count}
                </strong>{' '}
                annoncé{count > 1 ? 's' : ''}
              </span>
            )}
            {hasTraceColumn && (
              <span className={counts ? 'flex w-20 justify-end' : 'ml-auto flex w-20 justify-end'}>
                {trace && (
                  // Member link (/api/trace/<id>): a Garmin course downloads as GPX (#246), guests log in (#252).
                  // The row already names the group: the text link reads "GPX" (as in the season timetable),
                  // its accessible name keeps the group.
                  <GpxLink href={trace.href} aria-label={traceDownloadLabel(trace.title)} compact variant="text" />
                )}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
