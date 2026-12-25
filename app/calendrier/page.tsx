import type { Metadata } from 'next';
import { getCalendarEvents, getNextScheduledRide } from '../lib/firebase/calendar';
import { getAllAttendance } from '../lib/firebase/attendance';
import { getAllEventReviews } from '../lib/firebase/event-reviews';
import { getMembers } from '../lib/firebase/members';
import { allWithMemberIds } from '../lib/ride-members';
import { getPhotoAlbums } from '../lib/firebase/galleries';
import { getTraceCatalogue } from '../lib/firebase/traces';
import { rideRoutes, type RideRoute } from './ride-routes';
import { eventAlbums, type EventAlbums } from '../lib/event-albums';
import { pollRespondentsByEvent } from '../lib/poll-attendance-loader';
import { calendarAttendees, type CalendarAttendee, type PollRespondent } from '../lib/poll-attendance';
import { getTodayIso } from '../utils/date';
import { getSessionUser } from '../lib/auth/session';
import CalendarSheet from './CalendarSheet';
import { withMemberTraceLinks } from '../lib/member-trace';

// The page reads the session (member names and reviews are for signed-in members only), so it is
// rendered per request; the Firebase reads underneath stay cached by their own tags.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  // Starts with the page's H1 (WCAG 2.4.2); the layout template appends the club name.
  title: 'Calendrier des sorties',
  description:
    'Les sorties du week-end du CC Saint-Martin Blanmont : horaires de départ, groupes, distances et trace de chaque sortie.',
};

export default async function CalendarPage() {
  const [rawEvents, allAttendance, rawReviews, sessionUser] = await Promise.all([
    getCalendarEvents(),
    getAllAttendance(),
    getAllEventReviews(),
    getSessionUser(),
  ]);
  const isAuthenticated = Boolean(sessionUser);
  // Who rode and what members wrote never reach an anonymous visitor's payload.
  const allReviews = isAuthenticated ? rawReviews : {};

  // Traces are for members: the page only carries their member links (#252).
  const events = withMemberTraceLinks(rawEvents);

  // Weekend poll answers of the rides around today: members who voted show in the drawer at once.
  const pollRespondents: Record<string, PollRespondent[]> = await pollRespondentsByEvent(
    events,
    getTodayIso()
  ).catch((error) => {
    console.error('Poll respondents not loaded for the calendar:', error);
    return {};
  });

  // Current member photos; the drawer falls back to initials when this read fails.
  const members = await getMembers().catch((error) => {
    console.error('Members not loaded for the calendar photos:', error);
    return [];
  });
  const photoById = new Map(members.map((m) => [m.id, m.photoUrl]));

  // Build attendance map: eventId -> { name, group, photoUrl }[] (check-in list completed by the poll).
  const attendanceMap: Record<string, CalendarAttendee[]> = {};
  const attendanceByEvent = new Map(allWithMemberIds(allAttendance, members).map((att) => [att.eventId, att]));
  // A ride is over the day after it: until then, late poll voters still join the list.
  const todayIso = getTodayIso();
  const isoDateById = new Map(events.map((e) => [e.id, e.isoDate]));
  for (const eventId of new Set([...attendanceByEvent.keys(), ...Object.keys(pollRespondents)])) {
    const isoDate = isoDateById.get(eventId);
    const rideOver = !isoDate || isoDate < todayIso;
    const attendees = calendarAttendees(attendanceByEvent.get(eventId), pollRespondents[eventId], photoById, rideOver);
    if (isAuthenticated && attendees.length > 0) attendanceMap[eventId] = attendees;
  }

  // Gallery albums of each ride (linked, and same-day candidates offered to admins).
  const albums: EventAlbums = await getPhotoAlbums()
    .then((list) => eventAlbums(rawEvents, list))
    .catch((error) => {
      console.error('Albums not loaded for the calendar:', error);
      return { linked: {}, candidates: {} };
    });

  // Catalogue route of each ride, drawn in the members' ride sheet. The cached public catalogue
  // (no fetch of its own); a failed read only leaves the sheet without its drawing.
  const routes: Record<string, RideRoute> = await getTraceCatalogue()
    .then(({ traces }) => rideRoutes(rawEvents, traces))
    .catch((error) => {
      console.error('Trace catalogue not loaded for the calendar:', error);
      return {};
    });

  const nextRide = getNextScheduledRide(events);

  return (
    <CalendarSheet
      events={events}
      attendanceMap={attendanceMap}
      reviews={allReviews}
      albums={albums}
      routes={routes}
      nextRide={nextRide}
      todayIso={todayIso}
    />
  );
}
