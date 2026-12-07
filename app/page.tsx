import React from 'react';
import {
  getBlogPosts,
  getActiveWeekendPoll,
  getCalendarEvents,
  getHeroSettings,
  getPollResponses,
  getLeaderboardEntries,
  getAllAttendance,
  getPhotoAlbums,
} from './lib/firebase';
import { getNextScheduledRide } from './lib/firebase/calendar';
import { getRideWeather } from './lib/weather';
import HomeCover from './components/home/HomeCover';
import HomeSlider from './components/home/HomeSlider';
import WeekendBoard from './components/home/WeekendBoard';
import GroupRoads from './components/home/GroupRoads';
import SeasonTimetable from './components/home/SeasonTimetable';
import CarreVertBand from './components/home/CarreVertBand';
import PhotoPlates from './components/home/PhotoPlates';
import JoinRoute from './components/home/JoinRoute';
import HomeBlogSection from './components/shared/HomeBlogSection';
import { tallyPoll, upcomingEvents, localTodayIso } from './components/home/homeData';
import { getSessionUser } from './lib/auth/session';
import { withMemberTraceLinks } from './lib/member-trace';
import { getCachedGroupSettings } from './lib/firebase/group-settings';
import { groupSummaryText } from './lib/groupSummary';
import { weekendTimes } from './lib/weekendSchedule';
import { carreVertSummary, nextRideSchedule } from './lib/home-sections';
import { loadRideRoute } from './lib/ride-route';
import { seasonWeeks } from './components/home/seasonWeeks';
import { cookies } from 'next/headers';
import RideReviewStrip from './components/home/RideReviewStrip';
import RideFeedbackStrip from './components/home/RideFeedbackStrip';
import { rideFeedbackFor, rideReviewRequestsFor } from './lib/ride-review-loader';
import { getRideReviewSettings } from './lib/firebase/ride-review-settings';
import { RIDE_REVIEW_SKIP_COOKIE, parseSkippedRides, pendingRideReviews } from './lib/ride-review';

/**
 * Home — La Feuille de Blanmont: the next departure printed as the title of the
 * club's own topographic sheet, the club's photo slider, then the groups as the
 * map legend, the season timetable, the weekend survey, the Carré Vert, the photo
 * plates and the logbook.
 */
export default async function Home(): Promise<React.ReactElement> {
  const [posts, activePoll, rawEvents, heroSettings, albums, rawEntries, allAttendance, sessionUser] =
    await Promise.all([
      getBlogPosts(),
      getActiveWeekendPoll(),
      getCalendarEvents(),
      getHeroSettings(),
      getPhotoAlbums(),
      getLeaderboardEntries(),
      getAllAttendance(),
      getSessionUser(),
    ]);

  const isMember = Boolean(sessionUser);
  // Traces are for members: the page only carries their member links (#252).
  const events = withMemberTraceLinks(rawEvents);
  const nextRide = getNextScheduledRide(events);
  const today = localTodayIso();
  // Closing weekday of the review window (/admin/settings), read once for both review strips.
  const reviewSettings = sessionUser ? await getRideReviewSettings() : null;
  const [weather, responses, coverRoute, rideReviews, rideFeedback] = await Promise.all([
    getRideWeather(nextRide.isoDate, nextRide.departure).catch(() => null),
    activePoll ? getPollResponses(activePoll.id) : Promise.resolve([]),
    // The route on the cover is for members (#252); resolved from the raw (not member) links.
    isMember ? loadRideRoute(getNextScheduledRide(rawEvents)) : Promise.resolve(null),
    // Members only: rides still open for review (closing weekday in /admin/settings) they rode,
    // with the traces they have not reviewed yet.
    sessionUser && reviewSettings
      ? rideReviewRequestsFor(
          sessionUser.id,
          rawEvents,
          allAttendance,
          today,
          reviewSettings.closeWeekday
        )
      : Promise.resolve([]),
    // Members only (traces and their reviews are for members): the riders' answers to the rides
    // still in that same window.
    reviewSettings
      ? rideFeedbackFor(rawEvents, today, reviewSettings.closeWeekday)
      : Promise.resolve([]),
  ]);
  const skippedRides = sessionUser
    ? parseSkippedRides((await cookies()).get(RIDE_REVIEW_SKIP_COOKIE)?.value)
    : [];
  const pendingReviews = pendingRideReviews(rideReviews).filter(
    (r) => !skippedRides.includes(r.eventId)
  );

  // Saturday calendar time only when the next ride is a Saturday event (summer 8h00 / 8h30).
  const schedule = nextRideSchedule(nextRide);
  const groupNames = groupSummaryText(await getCachedGroupSettings());
  const tally = tallyPoll(responses);
  // An "absent" answer counts: the member did vote.
  const hasVoted = Boolean(sessionUser) && responses.some((r) => r?.memberId === sessionUser?.id);
  const year = Number(today.slice(0, 4));
  const upcoming = upcomingEvents(events, today, 6);
  const seasonTotal = events.filter((e) => e.isoDate?.startsWith(String(year))).length;

  const { possible, riders } = carreVertSummary(rawEntries, events, allAttendance, year);

  const photoTotal = albums.reduce((sum, album) => sum + (album.photoCount || 0), 0);

  return (
    <div className="bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      <HomeCover
        nextRide={nextRide}
        weather={weather}
        heroSettings={heroSettings}
        schedule={schedule}
        groupNames={groupNames}
        activePoll={activePoll}
        ridersAnnounced={tally.riders}
        groupCounts={tally.byGroup}
        hasVoted={hasVoted}
        route={coverRoute}
        reviewSlot={
          pendingReviews.length > 0 ? (
            <RideReviewStrip requests={pendingReviews} />
          ) : rideFeedback.length > 0 ? (
            // Nothing left to review: show what the riders said, for the rest of the window.
            <RideFeedbackStrip ride={rideFeedback[0]} />
          ) : undefined
        }
      />
      <HomeSlider heroSettings={heroSettings} />
      <GroupRoads />
      <SeasonTimetable
        events={upcoming}
        totalThisSeason={seasonTotal}
        season={{ year, weeks: seasonWeeks(events, year, today) }}
      />
      <WeekendBoard poll={activePoll} tally={tally} hasVoted={hasVoted} />
      <CarreVertBand year={year} possible={possible} riders={riders} isAuthenticated={isMember} />
      <PhotoPlates
        albums={albums}
        slides={heroSettings.slides}
        albumCount={albums.length}
        photoCount={photoTotal}
      />
      <HomeBlogSection posts={posts} />
      <JoinRoute times={weekendTimes(schedule)} />
    </div>
  );
}
