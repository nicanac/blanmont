import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { getTraceCatalogue } from '@/app/lib/firebase/traces';
import { rideRoutes } from '@/app/calendrier/ride-routes';
import { RouteThumb } from '@/app/components/carte/RouteThumb';
import { rideTraceLinks } from '@/app/lib/ride-traces';
import Badge from '@/app/components/ui/Badge';
import { getBrusselsTodayIso } from '@/app/utils/date';
import { formatDateWeekday, formatDistances, formatRideDay } from '@/app/utils/format';
import AdminSection from '../components/AdminSection';
import { AdminRowActions } from '../components/AdminRowActions';
import {
  adminEyebrowClass,
  adminLedgerClass,
  adminQuietLinkClass,
  adminTextLinkClass,
} from '../components/admin-ui';
import DeleteEventButton from './components/DeleteEventButton';
import EventsHeader from './components/EventsHeader';
import EventsSeasonGrid from './components/EventsSeasonGrid';
import { eventsSeasonMonths } from './components/events-season';

export const metadata = { title: 'Événements & Sorties · Admin' };

export const dynamic = 'force-dynamic';

/** Past rides kept on the sheet: the last ten, newest first. */
const PAST_ROWS = 10;

/** Date column of the ledgers: « SAM. 5 DÉC. 2026 », as the dashboard « Feuille de route ». */
const dateCellClass =
  'font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2';

/**
 * /admin/events: the « Feuille de route » of the dashboard at full size. Upcoming rides as a ledger
 * (date, place and departure, trace coverage, edit and delete), past rides as a compact ledger beside it.
 */
export default async function AdminEventsPage(): Promise<React.ReactElement> {
  const events = await getCalendarEvents();
  // Catalogue route of each ride, drawn as a thumbnail in the ledger. The cached public
  // catalogue (no read of its own); a failed read only leaves the rows without a drawing.
  const routes = await getTraceCatalogue()
    .then(({ traces }) => rideRoutes(events, traces))
    .catch(() => ({}) as ReturnType<typeof rideRoutes>);

  // Club day (Europe/Brussels): on the UTC server, yesterday's ride stayed « à venir » until 01:00 or 02:00.
  const today = getBrusselsTodayIso();
  const upcoming = events
    .filter((e) => e.isoDate >= today)
    .map((event) => ({ event, traces: rideTraceLinks(event) }));
  const past = events.filter((e) => e.isoDate < today);
  const recentPast = past.slice(-PAST_ROWS).reverse();
  const linkedCount = upcoming.filter((r) => r.traces.length > 0).length;
  const toLink = upcoming.length - linkedCount;
  const year = Number(today.slice(0, 4));
  const seasonMonths = eventsSeasonMonths(events, year, today);
  const seasonToLink = seasonMonths.reduce((n, m) => n + m.toLink, 0);

  return (
    <div className="space-y-6">
      <EventsHeader
        legend={[
          {
            term: 'À venir',
            value: `${upcoming.length} sortie${upcoming.length > 1 ? 's' : ''}`,
            hint: upcoming[0]
              ? `prochaine ${formatDateWeekday(upcoming[0].event.isoDate)}`
              : undefined,
          },
          {
            term: 'Traces',
            value: `${linkedCount} / ${upcoming.length} liées`,
            hint: toLink > 0 ? `${toLink} à lier` : undefined,
          },
          { term: 'Passées', value: `${past.length} sortie${past.length > 1 ? 's' : ''}` },
        ]}
      />

      <AdminSection
        id="events-season"
        tone="card"
        title={`Saison ${year}`}
        description="Une marque par sortie : trace liée, GPX à lier ou passée sans trace. Une marque ouvre la sortie."
        aside={
          seasonToLink > 0 ? (
            <Badge variant="warning" size="sm">
              {seasonToLink} GPX à lier
            </Badge>
          ) : undefined
        }
      >
        <EventsSeasonGrid months={seasonMonths} currentMonth={Number(today.slice(5, 7))} />
      </AdminSection>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <AdminSection
          id="events-table-section"
          tone="band"
          title="Feuille de route : prochaines sorties"
          description="Rendez-vous programmés et couverture des traces GPX."
          aside={
            <Link href="/admin/traces" className={adminQuietLinkClass}>
              <span>Lier les traces</span>
              <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
          className="lg:col-span-8"
        >
          {upcoming.length === 0 ? (
            <p className="py-2 text-xs text-ink-3 dark:text-snow-3">
              Aucune sortie programmée à venir.{' '}
              <Link
                href="/admin/events/new"
                className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
              >
                Planifier une sortie
              </Link>{' '}
              ou{' '}
              <Link
                href="/admin/events/import"
                className="font-semibold text-brand-strong hover:underline dark:text-brand-soft"
              >
                importer le calendrier PDF
              </Link>
              .
            </p>
          ) : (
            <ol className={adminLedgerClass}>
              {upcoming.map(({ event, traces }) => {
                const day = formatRideDay(event.isoDate);
                const distances = formatDistances(event.distances);
                return (
                  <li
                    key={event.id}
                    className="grid grid-cols-1 items-center gap-x-4 gap-y-2 py-3 text-xs sm:grid-cols-[8.5rem_4rem_minmax(0,1fr)_auto]"
                  >
                    <span className={dateCellClass}>{formatDateWeekday(event.isoDate)}</span>

                    {/* The catalogue route the ride follows; an empty frame while no trace is linked. */}
                    <span
                      aria-hidden="true"
                      className="hidden h-12 w-16 items-center justify-center rounded-xs border border-line bg-paper-2 sm:flex dark:border-night-line dark:bg-night"
                    >
                      {event.traceId && routes[event.traceId] ? (
                        <RouteThumb
                          polyline={routes[event.traceId].polyline}
                          name={routes[event.traceId].name}
                          width={64}
                          height={48}
                          className="h-full w-full"
                          decorative
                        />
                      ) : null}
                    </span>

                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-bold text-ink dark:text-snow">{event.location}</p>
                      <p className="flex flex-wrap items-center gap-x-1.5 text-ink-3 dark:text-snow-3">
                        <span className="tabular-nums">
                          {event.departure ? `Départ ${event.departure}` : 'Départ à confirmer'}
                          {distances ? ` · ${distances}` : ''}
                        </span>
                        {/* The GPX links stay one click away, without printing the URLs. */}
                        {traces.map((trace) => (
                          <a
                            key={trace.index}
                            href={trace.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${trace.title || 'GPX'}, trace de la sortie du ${day} (nouvel onglet)`}
                            className="inline-flex items-center gap-0.5 font-semibold text-brand-strong hover:underline dark:text-brand-soft"
                          >
                            <span aria-hidden="true">·</span>
                            <span>{trace.title || 'GPX'}</span>
                            <ArrowTopRightOnSquareIcon className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ))}
                      </p>
                      {event.remarks && (
                        <p className="break-words text-ambre-ink dark:text-ambre">
                          {event.remarks}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 sm:justify-end">
                      {traces.length > 0 ? (
                        <Badge variant="success" size="sm">
                          {traces.length} trace{traces.length > 1 ? 's' : ''}
                        </Badge>
                      ) : (
                        <Link
                          href="/admin/traces"
                          aria-label={`À lier : trace de la sortie du ${day}`}
                        >
                          <Badge variant="warning" size="sm" interactive>
                            À lier
                          </Badge>
                        </Link>
                      )}
                      <Link
                        href={`/admin/events/${event.id}/edit`}
                        aria-label={`Modifier la sortie du ${day}`}
                        className={adminTextLinkClass}
                      >
                        Modifier
                      </Link>
                      <AdminRowActions className="ml-auto sm:ml-0">
                        <DeleteEventButton eventId={event.id} eventDate={event.isoDate} />
                      </AdminRowActions>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </AdminSection>

        <AdminSection
          tone="card"
          flush
          title="Sorties passées"
          aside={
            <span className={adminEyebrowClass}>
              {recentPast.length > 0 ? `${recentPast.length} dernières` : ''}
            </span>
          }
          className="lg:col-span-4"
        >
          {recentPast.length === 0 ? (
            <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">
              Aucune sortie passée au calendrier.
            </p>
          ) : (
            <ol className={adminLedgerClass}>
              {recentPast.map((event) => (
                <li
                  key={event.id}
                  className="flex items-center justify-between gap-3 px-5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className={dateCellClass}>{formatDateWeekday(event.isoDate)}</p>
                    <p className="truncate text-ink-3 dark:text-snow-3">{event.location}</p>
                  </div>
                  <AdminRowActions className="shrink-0">
                    <DeleteEventButton eventId={event.id} eventDate={event.isoDate} />
                  </AdminRowActions>
                </li>
              ))}
            </ol>
          )}
        </AdminSection>
      </div>
    </div>
  );
}
