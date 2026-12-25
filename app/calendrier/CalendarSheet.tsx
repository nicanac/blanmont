import React, { Suspense } from 'react';
import type { CalendarEvent, EventReview } from '../types';
import type { CalendarAttendee } from '../lib/poll-attendance';
import type { EventAlbums } from '../lib/event-albums';
import type { RideRoute } from './ride-routes';
import CalendarView from './CalendarView';
import CalendarSubscribeButton from './CalendarSubscribeButton';
import { HeartbeatLoader } from '../components/brand/HeartbeatLoader';
import { hasRideTrace } from '../lib/ride-traces';
import { SheetHeader } from '../components/carte/SheetHeader';
import { ridesInYear } from './calendar-helpers';

export interface CalendarSheetProps {
  events: CalendarEvent[];
  attendanceMap: Record<string, CalendarAttendee[]>;
  reviews: Record<string, EventReview[]>;
  albums: EventAlbums;
  routes: Record<string, RideRoute>;
  nextRide: { dateFormatted: string; departure: string; location: string };
  todayIso: string;
}

/**
 * The /calendrier sheet from data already read: the page (app/calendrier/page.tsx) and the practice of
 * « Le Brevet » (docs/brevet.md) print the same one.
 */
export default function CalendarSheet({
  events,
  attendanceMap,
  reviews,
  albums,
  routes,
  nextRide,
  todayIso,
}: CalendarSheetProps): React.ReactElement {
  // The year's programme, not every ride ever recorded (#565): the same season as the ribbon.
  const seasonYear = Number(todayIso.slice(0, 4));
  const seasonEvents = ridesInYear(events, seasonYear);
  const eventsWithGpx = events.filter((e) => hasRideTrace(e)).length;

  return (
    <div className="min-h-screen bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      <SheetHeader
        sheet="Calendrier"
        focus={{ x: 58, y: 66 }}
        title="Calendrier des sorties"
        description="Programme officiel des sorties route, gravel et VTT de la saison. Horaires de départ, traces GPX à télécharger et débriefings du peloton."
        legend={[
          {
            term: 'Prochaine sortie',
            value: nextRide.dateFormatted,
            hint: `Départ ${nextRide.departure} · ${nextRide.location}`,
          },
          { term: `Sorties au programme ${seasonYear}`, value: `${seasonEvents} sorties` },
          { term: 'Traces GPX', value: `${eventsWithGpx} disponibles` },
        ]}
        actions={<CalendarSubscribeButton />}
      />

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <Suspense
          fallback={<HeartbeatLoader layout="inline" label="Chargement de l'agenda…" />}
        >
          <CalendarView
            events={events}
            attendanceMap={attendanceMap}
            initialReviewsMap={reviews}
            albums={albums}
            routes={routes}
          />
        </Suspense>
      </section>
    </div>
  );
}
