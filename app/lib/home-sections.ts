import type { CalendarEvent, Member } from '@/app/types';
import type { LeaderboardEntry } from './firebase/leaderboard';
import type { EventAttendance } from './firebase/attendance';
import type { SessionUser } from './auth/session-token';
import type HomeCover from '@/app/components/home/HomeCover';
import type WeekendBoard from '@/app/components/home/WeekendBoard';
import type SeasonTimetable from '@/app/components/home/SeasonTimetable';
import type CarreVertBand from '@/app/components/home/CarreVertBand';
import type PhotoPlates from '@/app/components/home/PhotoPlates';
import type PassCard from '@/app/components/app-dashboard/PassCard';
import type HomeBlogSection from '@/app/components/shared/HomeBlogSection';
import {
  getBlogPosts,
  getActiveWeekendPoll,
  getCalendarEvents,
  getHeroSettings,
  getPollResponses,
  getLeaderboardEntries,
  getAllAttendance,
  getPhotoAlbums,
  getMemberCotisation,
  getMembers,
} from './firebase';
import { seasonAttendance } from './member-pass';
import { carreVertStandings } from './carre-vert-attendance';
import { brusselsTodayIso } from './poll-selection';
import { allWithMemberIds } from './ride-members';
import { getNextScheduledRide, type ScheduledRideInfo } from './firebase/calendar';
import { getRideWeather } from './weather';
import { calculateLeaderboardFromAttendance, getPossibleCarresCount } from './carreVert';
import { tallyPoll, upcomingEvents, localTodayIso } from '@/app/components/home/homeData';
import { withMemberTraceLinks } from './member-trace';
import { getCachedGroupSettings } from './firebase/group-settings';
import { groupSummaryText } from './groupSummary';
import { weekendSchedule, type WeekendSchedule } from './weekendSchedule';
import { weekendTraces, type WeekendTrace } from './poll-share';
import { withTraceRoutes, type TraceRoute } from './trace-route';
import { loadRideRoute } from './ride-route';
import { seasonWeeks } from '@/app/components/home/seasonWeeks';
import type { AppWidgetId } from './app-dashboard';

/**
 * Data of the home sections, shared by the home page (app/page.tsx) and the phone-app dashboard
 * (app/mon-tableau/page.tsx), so a section shows the same thing on both.
 */

/** Saturday calendar time only when the next ride is a Saturday event (summer 8h00 / 8h30). */
export function nextRideSchedule(nextRide: ScheduledRideInfo, now: Date = new Date()): WeekendSchedule {
  const nextIsSaturday = new Date(`${nextRide.isoDate}T12:00:00`).getDay() === 6;
  return weekendSchedule(now, nextRide.isCustomEvent && nextIsSaturday ? nextRide.departure : undefined);
}

/** The season's most regular riders for the Carré Vert band (8 by default), and the possible count. */
export function carreVertSummary(
  rawEntries: LeaderboardEntry[],
  events: CalendarEvent[],
  rawAttendance: EventAttendance[],
  members: Member[],
  year: number,
  limit = 8
): { possible: number; riders: Array<{ id: string; name: string; group: string; rides: number }> } {
  const { entries, allAttendance } = carreVertStandings(rawEntries, rawAttendance, members);
  const possible = getPossibleCarresCount(events, year, { maxIsoDate: brusselsTodayIso() });
  const riders = calculateLeaderboardFromAttendance(entries, events, allAttendance, year)
    .filter((entry) => entry.rides > 0)
    .slice(0, limit)
    .map((entry) => ({ id: entry.id, name: entry.name, group: entry.group, rides: entry.rides }));
  return { possible, riders };
}

type Props<C> = C extends (props: infer P) => unknown ? P : never;

/** Props of each dashboard block, present only for the blocks asked for. */
export interface AppDashboardSections {
  depart?: Props<typeof HomeCover>;
  sondage?: Props<typeof WeekendBoard>;
  calendrier?: Props<typeof SeasonTimetable>;
  traces?: { traces: Array<WeekendTrace & { route: TraceRoute | null }> };
  'carre-vert'?: Props<typeof CarreVertBand>;
  pass?: Props<typeof PassCard>;
  actualites?: Props<typeof HomeBlogSection>;
  photos?: Props<typeof PhotoPlates>;
}

const none = <T,>(value: T): Promise<T> => Promise.resolve(value);

/**
 * Loads only what the chosen blocks need, in parallel. Traces and the pass are for members: the
 * server never loads them for a guest (#252), whatever `widgets` says.
 */
export async function loadAppDashboardSections(
  widgets: readonly AppWidgetId[],
  session: SessionUser | null
): Promise<AppDashboardSections> {
  const want = (id: AppWidgetId): boolean => widgets.includes(id);
  const needsEvents = ['depart', 'calendrier', 'traces', 'carre-vert'].some((id) => want(id as AppWidgetId));
  const needsPoll = want('depart') || want('sondage') || (want('traces') && !!session);
  const needsHero = want('depart') || want('photos');
  const needsCarre = want('carre-vert');
  // The pass shows the member's cotisation and its attendance against last season (members only).
  const needsPass = want('pass') && !!session;

  const [rawEvents, activePoll, heroSettings, posts, albums, rawEntries, allAttendance, members, cotisation] = await Promise.all([
    needsEvents ? getCalendarEvents() : none([] as CalendarEvent[]),
    needsPoll ? getActiveWeekendPoll() : none(null),
    needsHero ? getHeroSettings() : none(null),
    want('actualites') ? getBlogPosts() : none([]),
    want('photos') ? getPhotoAlbums() : none([]),
    needsCarre ? getLeaderboardEntries() : none([] as LeaderboardEntry[]),
    needsCarre || needsPass ? getAllAttendance() : none([] as EventAttendance[]),
    needsCarre || needsPass ? getMembers() : none([] as Member[]),
    needsPass && session ? getMemberCotisation(session.id) : none(null),
  ]);

  // Traces are for members: the page only carries their member links (#252).
  const events = withMemberTraceLinks(rawEvents);
  const nextRide = want('depart') ? getNextScheduledRide(events) : null;
  const [weather, responses, traces, groupSettings, coverRoute] = await Promise.all([
    nextRide ? getRideWeather(nextRide.isoDate, nextRide.departure).catch(() => null) : none(null),
    activePoll && (want('depart') || want('sondage')) ? getPollResponses(activePoll.id) : none([]),
    want('traces') && session && activePoll
      ? withTraceRoutes(weekendTraces(rawEvents, activePoll.weekendIsoDate))
      : none([]),
    want('depart') ? getCachedGroupSettings() : none(null),
    // The route on the cover is for members (#252), from the raw (not member) trace links.
    nextRide && session ? loadRideRoute(getNextScheduledRide(rawEvents)) : none(null),
  ]);

  const tally = tallyPoll(responses);
  // An "absent" answer counts: the member did vote.
  const hasVoted = Boolean(session) && responses.some((r) => r?.memberId === session?.id);
  const today = localTodayIso();
  const year = Number(today.slice(0, 4));

  const sections: AppDashboardSections = {};
  if (nextRide && heroSettings && groupSettings) {
    sections.depart = {
      nextRide,
      weather,
      heroSettings,
      schedule: nextRideSchedule(nextRide),
      groupNames: groupSummaryText(groupSettings),
      activePoll,
      ridersAnnounced: tally.riders,
      groupCounts: tally.byGroup,
      hasVoted,
      route: coverRoute,
    };
  }
  if (want('sondage')) sections.sondage = { poll: activePoll, tally, hasVoted };
  if (want('calendrier')) {
    sections.calendrier = {
      events: upcomingEvents(events, today, 6),
      totalThisSeason: events.filter((e) => e.isoDate?.startsWith(String(year))).length,
      season: { year, weeks: seasonWeeks(events, year, today) },
    };
  }
  if (want('traces') && session) sections.traces = { traces };
  if (needsCarre) {
    sections['carre-vert'] = { year, ...carreVertSummary(rawEntries, events, allAttendance, members, year), isAuthenticated: !!session };
  }
  if (needsPass && session) {
    sections.pass = {
      memberName: session.name ?? '',
      cotisationStatus: cotisation?.status,
      cotisationPaidAt: cotisation?.paidAt,
      attendance: seasonAttendance(allWithMemberIds(allAttendance, members), session.id, today),
    };
  }
  if (want('actualites')) sections.actualites = { posts };
  if (want('photos') && heroSettings) {
    sections.photos = {
      albums,
      slides: heroSettings.slides,
      albumCount: albums.length,
      photoCount: albums.reduce((sum, album) => sum + (album.photoCount || 0), 0),
    };
  }
  return sections;
}

