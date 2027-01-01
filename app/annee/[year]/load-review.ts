import {
  getAllFeedback,
  getCalendarEvents,
  getLeaderboardEntries,
  getMembers,
  getTraceSummaries,
} from '@/app/lib/firebase';
import { getAllAttendance } from '@/app/lib/firebase/attendance';
import { getAllRides, getAllVotes } from '@/app/lib/firebase/saturday-ride';
import { buildYearReview, withGpsCourses, type YearReview } from '@/app/lib/year-review';
import { garminRideTracks } from '@/app/lib/garmin-ride-tracks';

/** A failed read leaves that part of the season empty instead of failing the page. */
const safe = <T,>(promise: Promise<T[]>): Promise<T[]> => promise.catch(() => []);

/** The season of `year` as the year page and its film tell it. */
export async function loadYearReview(year: number): Promise<YearReview> {
  const [entries, events, allAttendance, traces, members, saturdayRides, votes, feedback] = await Promise.all([
    safe(getLeaderboardEntries()),
    safe(getCalendarEvents()),
    safe(getAllAttendance()),
    safe(getTraceSummaries()),
    safe(getMembers()),
    safe(getAllRides()),
    safe(getAllVotes()),
    safe(getAllFeedback()),
  ]);
  const base = buildYearReview({ year, entries, events, allAttendance, traces, members, saturdayRides, votes, feedback });
  // Rides with no catalog trace: the course of a member's own GPS ride that day, when there is one.
  const untraced = base.rides.filter((r) => !r.routeId).map((r) => ({ isoDate: r.isoDate, distance: r.distance }));
  return withGpsCourses(base, await garminRideTracks(year, untraced));
}
