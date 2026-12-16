'use client';

import React, { use } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { estimateGroupDurations } from '@/app/features/traces/lib/catalogue';
import { memberTraceHref } from '@/app/lib/member-trace';
import type { WeekendTrace } from '@/app/lib/poll-share';
import { traceKey } from '@/app/lib/poll-traces';
import { traceDownloadLabel } from '@/app/lib/ride-traces';
import type { TraceRoute } from '@/app/lib/trace-route';
import { formatFrenchDate } from '@/app/utils/date';
import { formatNumber } from '@/app/utils/format';
import { cn } from '@/app/utils/cn';
import { SkeletonBlock, SkeletonLine, SkeletonMap, SkeletonRegion } from '@/app/components/carte/SheetSkeleton';

// Leaflet touches `window`: client only, loaded only when a trace can be drawn.
const MapPreview = dynamic(() => import('@/app/components/ui/MapPreview'), {
  ssr: false,
  loading: () => <div className="size-full bg-paper-2 dark:bg-night-3" />,
});

const NBSP = ' ';
const km = new Intl.NumberFormat('fr-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const metres = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 0 });

/** "Samedi 28 novembre". */
export function traceDayLabel(isoDate: string): string {
  const label = formatFrenchDate(isoDate, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: undefined,
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** "104,7 km · 523 m D+" (French decimal comma, non-breaking space before units). */
export function traceFacts(route: Pick<TraceRoute, 'distanceKm' | 'elevationM'>): string {
  const parts = [`${km.format(route.distanceKm)}${NBSP}km`];
  if (route.elevationM !== undefined) parts.push(`${metres.format(route.elevationM)}${NBSP}m D+`);
  return parts.join(' · ');
}

/** Same label as the home page, the calendar and the next-ride card (#252, #259). */
export const TRACE_DOWNLOAD_LABEL = traceDownloadLabel('');

/**
 * Light "GPX" download link printed at the end of a group row of the poll breakdown (a link,
 * not a button). Same member route as the button below the map; its name carries the group.
 * The hit area grows to 44 px on touch screens without making the row taller.
 */
export function TraceGpxLink({
  trace,
  groupName,
}: {
  trace: Pick<WeekendTrace, 'eventId' | 'index'>;
  groupName: string;
}): React.ReactElement {
  return (
    <a
      href={memberTraceHref(trace.eventId, trace.index)}
      aria-label={traceDownloadLabel(groupName)}
      className="relative inline-flex items-center gap-1 font-narrow text-xs font-bold tracking-[0.04em] text-brand-strong underline decoration-1 underline-offset-[3px] transition-colors hover:text-brand focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] pointer-coarse:after:-inset-y-3.5 dark:text-brand-soft dark:hover:text-white"
    >
      <ArrowDownTrayIcon className="size-3.5 shrink-0" aria-hidden="true" />
      GPX
    </a>
  );
}

/** Member download under the map: a Garmin course downloads as GPX (#246), any other source
 *  redirects to it; a guest is sent to the login page (#252). Same link while the map loads. */
function TraceDownloadButton({ trace }: { trace: WeekendTrace }): React.ReactElement {
  const day = traceDayLabel(trace.isoDate);
  // "Samedi 28 novembre · GR1" when the ride has one trace per group or distance.
  const heading = trace.label ? `${day} · ${trace.label}` : day;
  return (
    <a
      href={memberTraceHref(trace.eventId, trace.index)}
      aria-label={`${TRACE_DOWNLOAD_LABEL} · ${heading}`}
      className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-full')}
    >
      <ArrowDownTrayIcon className="size-4 shrink-0" aria-hidden="true" />
      {TRACE_DOWNLOAD_LABEL}
    </a>
  );
}

/** "Samedi 28 novembre · GR1": known before the route, printed by the figure and its skeleton. */
function TraceDay({ trace }: { trace: Pick<WeekendTrace, 'isoDate' | 'label'> }): React.ReactElement {
  return (
    <span className="block font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
      {traceDayLabel(trace.isoDate)}
      {trace.label && (
        <>
          {' · '}
          <span className="text-brand">{trace.label}</span>
        </>
      )}
    </span>
  );
}

function TraceFigure({
  trace,
  linked,
  reveal = false,
}: {
  trace: WeekendTrace;
  /** The download sits in a group row of the breakdown: no button under the map. */
  linked: boolean;
  /** The route streamed in after the page: its map and figures develop in (`.sheet-reveal`). */
  reveal?: boolean;
}): React.ReactElement {
  const revealClass = reveal ? 'sheet-reveal' : undefined;
  const { route } = trace;
  const durationsId = React.useId();
  const durations = route ? estimateGroupDurations(route.distanceKm, route.elevationM) : [];
  const hasElevation =
    typeof route?.elevationM === 'number' && Number.isFinite(route.elevationM) && route.elevationM > 0;
  // The catalogue page of the route, when the ride's trace is in the catalogue.
  const pageHref = trace.traceId ? `/traces/${encodeURIComponent(trace.traceId)}` : null;

  return (
    <figure className="space-y-3">
      {route && (
        // Static preview: the caption below carries the facts for assistive tech.
        // The map is a pointer shortcut to the route page; the title link is the keyboard one.
        <div className={cn('relative h-56 overflow-hidden rounded-sm border border-line dark:border-night-line', revealClass)}>
          <MapPreview
            summaryPolyline={route.polyline}
            interactive={false}
            strokeWeight={3}
            className="min-h-0 [&_.leaflet-container]:rounded-none"
          />
          {pageHref && (
            <Link
              href={pageHref}
              tabIndex={-1}
              aria-hidden="true"
              className="absolute inset-0 z-[1000] hover:bg-ink/5"
            />
          )}
        </div>
      )}
      <figcaption className="space-y-1">
        <TraceDay trace={trace} />
        {route?.name && (
          <span className={cn('block break-words font-semiwide text-sm font-extrabold leading-tight text-ink dark:text-snow', revealClass)}>
            {pageHref ? (
              <Link
                href={pageHref}
                className="underline decoration-1 underline-offset-[3px] hover:text-brand focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                {route.name}
                <span className="sr-only"> · voir la fiche du parcours</span>
              </Link>
            ) : (
              route.name
            )}
          </span>
        )}
        {route && (
          <span className={cn('block font-narrow text-xs font-bold tabular-nums text-ink-2 dark:text-snow-2', revealClass)}>
            {traceFacts(route)}
          </span>
        )}
      </figcaption>
      {durations.length > 0 && (
        <div className={cn('@container space-y-1.5', revealClass)}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <p
              id={durationsId}
              className="font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3"
            >
              Temps estimés par groupe
            </p>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              {hasElevation ? 'Allure moyenne incluant le dénivelé' : 'Allure moyenne'}
            </p>
          </div>
          <dl aria-labelledby={durationsId} className="grid grid-cols-2 gap-2 @md:grid-cols-4">
            {durations.map((g) => (
              <div
                key={g.code}
                className="rounded-sm border border-line bg-paper px-2.5 py-2 dark:border-night-line dark:bg-night-3"
              >
                <dt className="font-narrow text-legend font-bold uppercase leading-tight tracking-[0.08em] text-ink-3 dark:text-snow-3">
                  {g.label}
                </dt>
                <dd className="mt-1 flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5 tabular-nums">
                  <span className="font-wide text-base font-extrabold text-ink dark:text-snow">
                    {g.duration}
                  </span>
                  <span className="font-narrow text-xs text-ink-3 dark:text-snow-3">
                    {formatNumber(g.speedKmh, 1)}&nbsp;km/h
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {!linked && <TraceDownloadButton trace={trace} />}
    </figure>
  );
}

/**
 * GPS traces the calendar lists for the poll's weekend, printed in the cartouche legend
 * column under the group breakdown: map preview, course name, distance and D+,
 * estimated durations per group, and the GPX download.
 */
/**
 * The figure while its route is still being resolved on the server: the date, the group and
 * the download are known and printed for real; the map, name, distance and durations are
 * placeholders of the same size, and only for a link the server is drawing (`drawable`).
 */
function TraceFigureSkeleton({
  trace,
  linked,
}: {
  trace: WeekendTrace;
  linked: boolean;
}): React.ReactElement {
  return (
    <figure className="space-y-3">
      {trace.drawable && (
        <SkeletonMap className="h-56 rounded-sm border border-line dark:border-night-line" />
      )}
      <figcaption className="space-y-1">
        <TraceDay trace={trace} />
        {trace.drawable && (
          <>
            <SkeletonLine className="w-2/3 font-semiwide text-sm leading-tight" />
            <SkeletonLine className="w-2/5 font-narrow text-xs" />
          </>
        )}
      </figcaption>
      {trace.drawable && (
        <div className="@container space-y-1.5">
          <SkeletonLine className="w-1/2 font-narrow text-legend" />
          <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock
                key={i}
                className="h-15 rounded-sm border border-line dark:border-night-line"
              />
            ))}
          </div>
        </div>
      )}
      {!linked && <TraceDownloadButton trace={trace} />}
    </figure>
  );
}

/** Heading and list shared by the traces, their skeleton and their streamed version. */
function TracesSection({
  count,
  children,
}: {
  count: number;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section aria-labelledby="sondage-traces" className="space-y-3">
      <h2
        id="sondage-traces"
        className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3"
      >
        {count > 1 ? 'Tracés GPS du week-end' : 'Tracé GPS du week-end'}
      </h2>
      <ul className="space-y-6">{children}</ul>
    </section>
  );
}

/**
 * GPS traces the calendar lists for the poll's weekend, printed in the cartouche legend
 * column under the group breakdown: map preview, course name, distance and D+,
 * estimated durations per group, and the GPX download.
 */
export default function WeekendTraces({
  traces,
  linkedKeys,
  reveal = false,
}: {
  traces: readonly WeekendTrace[];
  /** `traceKey()` of the traces whose GPX link already sits in a group row of the breakdown. */
  linkedKeys?: ReadonlySet<string>;
  /** The routes streamed in after the page (`StreamedWeekendTraces`): they develop in. */
  reveal?: boolean;
}): React.ReactElement | null {
  if (traces.length === 0) return null;
  return (
    <TracesSection count={traces.length}>
      {traces.map((t) => (
        <li key={`${t.eventId}-${t.index}`}>
          <TraceFigure trace={t} linked={linkedKeys?.has(traceKey(t)) ?? false} reveal={reveal} />
        </li>
      ))}
    </TracesSection>
  );
}

/** Suspense fallback of the traces: same section, each figure as its skeleton. */
export function WeekendTracesSkeleton({
  traces,
  linkedKeys,
}: {
  traces: readonly WeekendTrace[];
  linkedKeys?: ReadonlySet<string>;
}): React.ReactElement | null {
  if (traces.length === 0) return null;
  return (
    <SkeletonRegion label="Chargement des cartes des tracés…">
      <TracesSection count={traces.length}>
        {traces.map((t) => (
          <li key={`${t.eventId}-${t.index}`}>
            <TraceFigureSkeleton trace={t} linked={linkedKeys?.has(traceKey(t)) ?? false} />
          </li>
        ))}
      </TracesSection>
    </SkeletonRegion>
  );
}

/**
 * The traces once the server has resolved their routes (Garmin, Komoot, GPX): reads the
 * promise the page started without waiting for it, so the vote renders first. Put it in a
 * `<Suspense>` whose fallback is `WeekendTracesSkeleton`.
 */
export function StreamedWeekendTraces({
  routes,
  linkedKeys,
}: {
  routes: Promise<WeekendTrace[]>;
  linkedKeys?: ReadonlySet<string>;
}): React.ReactElement | null {
  return <WeekendTraces traces={use(routes)} linkedKeys={linkedKeys} reveal />;
}
