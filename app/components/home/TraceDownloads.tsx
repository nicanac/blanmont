'use client';

import React from 'react';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { RoadSwatch } from '@/app/components/carte/RoadSwatch';
import { PACE_GROUPS, type PaceGroupCode } from '@/app/constants/cycling';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { traceDownloadLabel, type RideTraceLink } from '@/app/lib/ride-traces';
import { cn } from '@/app/utils/cn';

/**
 * The pace group a trace is named after, matched on the group's configured name ("GR1")
 * or its code ("A"). Traces named by distance ("110 km") belong to no group.
 */
export function traceGroup(
  title: string,
  label: (code: string) => string
): PaceGroupCode | null {
  const wanted = title.trim().toLowerCase();
  if (!wanted) return null;
  const match = PACE_GROUPS.find(
    (g) => g.id.toLowerCase() === wanted || label(g.id).toLowerCase() === wanted
  );
  return match ? match.id : null;
}

const cell =
  'inline-flex items-center gap-2 px-3 font-narrow text-[13px] font-bold uppercase tracking-[0.08em]';
/** A lone link carries its own border: 44px (48px on large screens), like the action beside it. */
const loneHeight = 'min-h-11 lg:min-h-12';
/** Segments sit inside the group's 1px border: 2px less, so the group matches the action's height. */
const segmentHeight = 'min-h-[2.625rem] lg:min-h-[2.875rem]';
const link =
  'text-ink transition-colors hover:bg-ink hover:text-white focus-visible:-outline-offset-4 dark:text-snow dark:hover:bg-snow dark:hover:text-night';

interface TraceDownloadsProps {
  /** The ride's download links, main trace first (`rideTraceLinks`). */
  traces: RideTraceLink[];
  className?: string;
}

/**
 * The ride's GPX downloads, printed next to "Je roule" so they show at first sight:
 * a "GPX" key then one segment per trace, each marked with its group's road symbol.
 * A ride with a single unnamed trace shows one "GPX" link.
 */
export default function TraceDownloads({
  traces,
  className,
}: TraceDownloadsProps): React.ReactElement | null {
  const { label } = useGroupLabels();
  if (traces.length === 0) return null;

  if (traces.length === 1 && !traces[0].title) {
    // Member link (/api/trace/<id>): a Garmin course downloads as GPX (#246), guests log in (#252).
    return (
      <a
        href={traces[0].href}
        aria-label={traceDownloadLabel('')}
        className={cn(
          cell,
          loneHeight,
          link,
          'justify-center rounded-md border border-ink dark:border-snow-2',
          className
        )}
      >
        <ArrowDownTrayIcon className="size-4 shrink-0" aria-hidden="true" />
        GPX
      </a>
    );
  }

  return (
    <div
      role="group"
      aria-label="Traces GPX"
      className={cn(
        'inline-flex overflow-hidden rounded-md border border-ink dark:border-snow-2',
        className
      )}
    >
      <span
        className={cn(cell, segmentHeight, 'bg-paper-2 text-ink dark:bg-night-3 dark:text-snow')}
        aria-hidden="true"
      >
        <ArrowDownTrayIcon className="size-4 shrink-0" />
        <span className="sm:hidden">GPX</span>
        <span className="hidden sm:inline">Télécharger le GPX</span>
      </span>
      {traces.map((trace) => {
        const group = traceGroup(trace.title, label);
        return (
          <a
            key={trace.index}
            href={trace.href}
            // The visible group name stays inside the accessible name (WCAG 2.5.3).
            aria-label={traceDownloadLabel(trace.title)}
            // When the group is stretched (phones), the trace segments share the extra width.
            className={cn(
              cell,
              segmentHeight,
              link,
              'grow justify-center border-l border-ink dark:border-snow-2'
            )}
          >
            {group && <RoadSwatch group={group} className="w-5" />}
            {trace.title}
          </a>
        );
      })}
    </div>
  );
}
