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
import { rideReviewSlot } from './components/home/RideReviewSlot';
import { loadHomeRideReview } from './lib/home-ride-review';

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
  const [weather, responses, coverRoute, rideReview] = await Promise.all([
    getRideWeather(nextRide.isoDate, nextRide.departure).catch(() => null),
    activePoll ? getPollResponses(activePoll.id) : Promise.resolve([]),
    // The route on the cover is for members (#252); resolved from the raw (not member) links.
    isMember ? loadRideRoute(getNextScheduledRide(rawEvents)) : Promise.resolve(null),
    // Members only: the post-ride card (rider-of-the-day vote, trace reviews, then the answers).
    loadHomeRideReview(sessionUser?.id, rawEvents, allAttendance, today),
  ]);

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
        reviewSlot={rideReviewSlot(rideReview) ?? undefined}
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
