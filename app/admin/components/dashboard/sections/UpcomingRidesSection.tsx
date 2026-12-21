import React from 'react';
import Link from 'next/link';
import Badge from '@/app/components/ui/Badge';
import { formatDashboardDate, type AdminDashboardData } from '../../../lib/dashboard-data';

export default function UpcomingRidesSection({
  upcomingRides,
  saturdayDeparture,
}: Pick<AdminDashboardData, 'upcomingRides' | 'saturdayDeparture'>): React.ReactElement {
  return (
    <section
      aria-labelledby="upcoming-rides-heading"
      className="border-t-2 border-ink dark:border-snow-2 border-x border-b border-x-line border-b-line dark:border-x-night-line dark:border-b-night-line bg-white dark:bg-night-2 p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line dark:border-night-line pb-3">
        <div>
          <h2
            id="upcoming-rides-heading"
            className="font-wide text-base font-extrabold uppercase tracking-tight text-ink dark:text-snow"
          >
            Feuille de route : Prochaines sorties
          </h2>
          <p className="text-xs text-ink-3 dark:text-snow-3 mt-0.5">
            Rendez-vous programmés et couverture des traces GPX
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-narrow text-xs font-bold uppercase tracking-wider">
          <Link
            href="/admin/events"
            className="text-brand-strong hover:underline dark:text-brand-soft"
          >
            Calendrier
          </Link>
          <Link
            href="/admin/events/import"
            className="text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
          >
            Importer PDF
          </Link>
          <Link
            href="/admin/traces"
            className="text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow hover:underline"
          >
            Traces &amp; GPX
          </Link>
        </div>
      </div>

      {upcomingRides.length === 0 ? (
        <p className="text-xs text-ink-3 dark:text-snow-3 py-4">
          Aucune sortie programmée à venir.{' '}
          <Link
            href="/admin/events/new"
            className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
          >
            Planifier une sortie
          </Link>
          .
        </p>
      ) : (
        <ol className="divide-y divide-line dark:divide-night-line">
          {upcomingRides.map(({ event, traceCount: rideTracesCount }) => (
            <li
              key={event.id}
              className="grid grid-cols-1 sm:grid-cols-[8rem_minmax(0,1fr)_auto_auto] items-center gap-2 sm:gap-4 py-3 text-xs"
            >
              <span className="font-narrow font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2 tabular-nums">
                {formatDashboardDate(event.isoDate)}
              </span>
              <div className="min-w-0">
                <p className="font-bold text-ink dark:text-snow truncate">
                  {event.location || 'Place de la Féchère, Blanmont'}
                </p>
                <p className="text-ink-3 dark:text-snow-3 truncate">
                  Départ {event.departure || saturdayDeparture}
                  {event.distances ? ` · ${event.distances}` : ''}
                </p>
              </div>
              <div>
                {rideTracesCount > 0 ? (
                  <Badge variant="success" size="sm">
                    {rideTracesCount} trace{rideTracesCount > 1 ? 's' : ''}
                  </Badge>
                ) : (
                  <Link href="/admin/traces">
                    <Badge variant="warning" size="sm">
                      À lier
                    </Badge>
                  </Link>
                )}
              </div>
              <Link
                href={`/admin/events/${event.id}/edit`}
                className="font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft sm:text-right"
              >
                Modifier
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
