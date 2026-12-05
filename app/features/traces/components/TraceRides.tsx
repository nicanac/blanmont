import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, CalendarDaysIcon, ClockIcon, MapPinIcon } from '@heroicons/react/20/solid';
import AnimatedContent from '@/app/components/reactbits/AnimatedContent';
import CountUp from '@/app/components/reactbits/CountUp';
import Badge from '@/app/components/ui/Badge';
import { formatFrenchDate } from '@/app/utils/date';
import type { TraceRide, TraceRides as TraceRidesData } from '@/app/lib/trace-links';

/** Past rides printed at once; the older ones fold into a « Voir les … » disclosure. */
export const PAST_RIDES_SHOWN = 4;

const sectionTitle = 'font-semiwide text-lg font-extrabold text-ink dark:text-snow';

/** The calendar sheet that opens this ride. */
export const rideHref = (ride: Pick<TraceRide, 'id'>): string => `/calendrier?event=${encodeURIComponent(ride.id)}`;

const DAY_MS = 86_400_000;

/** "Aujourd’hui", "Demain", "Dans 5 jours". */
export function countdownLabel(isoDate: string, todayIso: string): string {
  const days = Math.round((Date.parse(`${isoDate}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / DAY_MS);
  if (!Number.isFinite(days) || days <= 0) return 'Aujourd’hui';
  if (days === 1) return 'Demain';
  return `Dans ${days} jours`;
}

/** Day, month and year of a ride as the date plate prints them. */
function datePlate(isoDate: string): { day: string; month: string; year: string } {
  return {
    day: formatFrenchDate(isoDate, { weekday: undefined, day: 'numeric', month: undefined, year: undefined }),
    month: formatFrenchDate(isoDate, { weekday: undefined, day: undefined, month: 'short', year: undefined }).replace(/\.$/, ''),
    year: isoDate.slice(0, 4),
  };
}

/** Group, distances and the trace's own label, as small facts under the place. */
function RideFacts({ ride }: { ride: TraceRide }): React.ReactElement | null {
  const facts = [ride.group, ride.distances && `${ride.distances} km`].filter(Boolean);
  if (facts.length === 0 && !ride.label) return null;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-narrow text-xs text-ink-3 tabular-nums dark:text-snow-3">
      {facts.map((fact) => (
        <span key={fact}>{fact}</span>
      ))}
      {ride.label && (
        <Badge variant="paper" size="sm">
          {ride.label}
        </Badge>
      )}
    </p>
  );
}

/** An upcoming ride: a date plate, the place, the departure and a countdown. */
function UpcomingRide({ ride, todayIso }: { ride: TraceRide; todayIso: string }): React.ReactElement {
  const plate = datePlate(ride.isoDate);
  return (
    <Link
      href={rideHref(ride)}
      className="group corner-ticks relative flex items-stretch gap-4 rounded-sm border border-line bg-white p-4 [--tick:var(--color-brand)] transition-[border-color,box-shadow,translate] duration-300 ease-(--ease-plot) hover:border-ink hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-safe:hover:-translate-y-0.5 dark:border-night-line dark:bg-night-2 dark:hover:border-snow-3"
    >
      <span
        aria-hidden="true"
        className="flex w-16 shrink-0 flex-col items-center justify-center rounded-sm border border-brand/30 bg-brand-tint py-2 text-brand-strong dark:bg-brand/15 dark:text-brand-soft"
      >
        <span className="font-narrow text-legend font-bold uppercase tracking-[0.12em]">{plate.month}</span>
        <span className="font-wide text-3xl font-extrabold leading-none tabular-nums">{plate.day}</span>
        <span className="font-narrow text-legend tabular-nums">{plate.year}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <Badge variant="brand-solid" size="sm">
            {countdownLabel(ride.isoDate, todayIso)}
          </Badge>
          <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
            {formatFrenchDate(ride.isoDate)}
          </span>
        </span>
        <span className="mt-1.5 flex items-center gap-1.5 font-semiwide text-base font-extrabold text-ink dark:text-snow">
          <MapPinIcon className="size-4 shrink-0 text-brand" aria-hidden="true" />
          <span className="truncate">{ride.location || 'Départ du club'}</span>
        </span>
        {ride.departure && (
          <span className="mt-1 flex items-center gap-1.5 text-sm text-ink-2 tabular-nums dark:text-snow-2">
            <ClockIcon className="size-4 shrink-0 text-ink-3 dark:text-snow-3" aria-hidden="true" />
            Départ {ride.departure}
          </span>
        )}
        <RideFacts ride={ride} />
      </span>
      <ArrowRightIcon
        className="size-5 shrink-0 self-center text-ink-3 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-0.5 group-hover:text-ink dark:text-snow-3 dark:group-hover:text-snow"
        aria-hidden="true"
      />
      <span className="sr-only">, voir au calendrier</span>
    </Link>
  );
}

/** One past ride on the timeline: a geodetic mark on the neatline, the date and the place. */
function PastRide({ ride }: { ride: TraceRide }): React.ReactElement {
  return (
    <li className="group/ride relative pl-6">
      <span
        aria-hidden="true"
        className="absolute left-[-4.5px] top-1.5 size-2 rotate-45 border border-ink bg-paper transition-colors group-hover/ride:bg-brand dark:border-snow-3 dark:bg-night"
      />
      <Link
        href={rideHref(ride)}
        className="-mx-2 -my-1 flex items-start justify-between gap-3 rounded-sm px-2 py-1 transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:bg-night-2"
      >
        <span className="min-w-0">
          <span className="block font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 tabular-nums dark:text-snow-3">
            {formatFrenchDate(ride.isoDate)}
          </span>
          <span className="block truncate font-semibold text-ink dark:text-snow">{ride.location || 'Départ du club'}</span>
          <RideFacts ride={ride} />
        </span>
        <ArrowRightIcon
          className="mt-4 size-4 shrink-0 text-ink-3 opacity-0 transition-[opacity,translate] duration-300 group-hover/ride:translate-x-0.5 group-hover/ride:opacity-100 group-focus-visible/ride:opacity-100 dark:text-snow-3"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

interface TraceRidesProps {
  rides: TraceRidesData;
  /** Brussels day (YYYY-MM-DD) the page was rendered for: splits upcoming from past rides. */
  todayIso: string;
}

/**
 * « Au calendrier du club » on the route sheet: the rides that follow this trace (#255 links),
 * upcoming ones as date plates with a countdown, past ones on a timeline. Each opens the ride in
 * the calendar. Server-rendered; React Bits only animates (reveal, count), the links work without it.
 */
export default function TraceRides({ rides, todayIso }: TraceRidesProps): React.ReactElement {
  const total = rides.upcoming.length + rides.past.length;
  const shownPast = rides.past.slice(0, PAST_RIDES_SHOWN);
  const foldedPast = rides.past.slice(PAST_RIDES_SHOWN);

  return (
    <section aria-labelledby="trace-sorties" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trace-sorties" className={sectionTitle}>
          Au calendrier du club
        </h2>
        {total > 0 && (
          <p className="inline-flex items-baseline gap-1.5 font-narrow text-sm text-ink-3 dark:text-snow-3">
            <CountUp to={total} duration={1.2} className="font-wide text-lg font-extrabold text-ink tabular-nums dark:text-snow" />
            {total > 1 ? 'sorties sur ce parcours' : 'sortie sur ce parcours'}
          </p>
        )}
      </div>

      {total === 0 ? (
        <p className="flex items-center gap-2 rounded-sm border border-dashed border-line px-4 py-3 text-sm text-ink-3 dark:border-night-line dark:text-snow-3">
          <CalendarDaysIcon className="size-4 shrink-0" aria-hidden="true" />
          Ce parcours n’a pas encore été programmé au calendrier du club.
        </p>
      ) : (
        <>
          {rides.upcoming.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-brand-strong dark:text-brand-soft">
                {rides.upcoming.length > 1 ? 'Prochains départs' : 'Prochain départ'}
              </h3>
              <AnimatedContent distance={32} duration={0.7} stagger={0.08} threshold={0.15} className={rides.upcoming.length > 1 ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-3'}>
                {rides.upcoming.map((ride) => (
                  <UpcomingRide key={ride.id} ride={ride} todayIso={todayIso} />
                ))}
              </AnimatedContent>
            </div>
          )}

          {rides.past.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                Déjà roulé par le peloton
              </h3>
              <AnimatedContent distance={24} direction="horizontal" reverse duration={0.6} threshold={0.15}>
                <ol className="space-y-4 border-l border-line pl-0 dark:border-night-line" aria-label="Sorties passées">
                  {shownPast.map((ride) => (
                    <PastRide key={ride.id} ride={ride} />
                  ))}
                </ol>
              </AnimatedContent>
              {foldedPast.length > 0 && (
                <details className="group/more">
                  <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink dark:text-snow dark:decoration-night-line dark:hover:decoration-snow [&::-webkit-details-marker]:hidden">
                    <span className="group-open/more:hidden">
                      {foldedPast.length > 1 ? `Voir les ${foldedPast.length} sorties précédentes` : 'Voir la sortie précédente'}
                    </span>
                    <span className="hidden group-open/more:inline">Masquer les sorties précédentes</span>
                  </summary>
                  <ol className="mt-3 space-y-4 border-l border-line dark:border-night-line" aria-label="Sorties précédentes">
                    {foldedPast.map((ride) => (
                      <PastRide key={ride.id} ride={ride} />
                    ))}
                  </ol>
                </details>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
