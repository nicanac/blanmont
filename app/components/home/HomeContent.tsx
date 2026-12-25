import React from 'react';
import { BrevetInvite } from '@/app/components/brevet/BrevetInvite';
import {
  getBlogPosts,
  getActiveWeekendPoll,
  getCalendarEvents,
  getHeroSettings,
  getPollResponses,
  getLeaderboardEntries,
  getAllAttendance,
  getPhotoAlbums,
  getMembers,
} from '@/app/lib/firebase';
import { getNextScheduledRide } from '@/app/lib/firebase/calendar';
import { getRideWeather } from '@/app/lib/weather';
import HomeCover from '@/app/components/home/HomeCover';
import HomeSlider from '@/app/components/home/HomeSlider';
import WeekendBoard from '@/app/components/home/WeekendBoard';
import GroupRoads from '@/app/components/home/GroupRoads';
import SeasonTimetable from '@/app/components/home/SeasonTimetable';
import CarreVertBand from '@/app/components/home/CarreVertBand';
import PhotoPlates from '@/app/components/home/PhotoPlates';
import JoinRoute from '@/app/components/home/JoinRoute';
import HomeBlogSection from '@/app/components/shared/HomeBlogSection';
import { tallyPoll, upcomingEvents, localTodayIso } from '@/app/components/home/homeData';
import type { SessionUser } from '@/app/lib/auth/session';
import { withMemberTraceLinks } from '@/app/lib/member-trace';
import { getCachedGroupSettings } from '@/app/lib/firebase/group-settings';
import { groupSummaryText } from '@/app/lib/groupSummary';
import { weekendTimes } from '@/app/lib/weekendSchedule';
import { carreVertSummary, nextRideSchedule } from '@/app/lib/home-sections';
import { loadRideRoute } from '@/app/lib/ride-route';
import { seasonWeeks } from '@/app/components/home/seasonWeeks';
import { rideReviewSlot } from '@/app/components/home/RideReviewSlot';
import { loadHomeRideReview } from '@/app/lib/home-ride-review';

/**
 * Home — La Feuille de Blanmont: the next departure printed as the title of the
 * club's own topographic sheet, the club's photo slider, then the groups as the
 * map legend, the season timetable, the weekend survey, the Carré Vert, the photo
 * plates and the logbook.
 *
 * `sessionUser` is passed in, never read here: `app/page.tsx` reads the session (members, rendered
 * per request) and `app/accueil-visiteur/page.tsx` passes null (visitors, ISR-cached; proxy.ts
 * rewrites `/` to it when there is no session cookie).
 */
export default async function HomeContent({
  sessionUser,
}: {
  sessionUser: SessionUser | null;
}): Promise<React.ReactElement> {
  const [posts, activePoll, rawEvents, heroSettings, albums, rawEntries, allAttendance, members] =
    await Promise.all([
      getBlogPosts(),
      getActiveWeekendPoll(),
      getCalendarEvents(),
      getHeroSettings(),
      getPhotoAlbums(),
      getLeaderboardEntries(),
      getAllAttendance(),
      getMembers(),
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

  const { possible, riders } = carreVertSummary(rawEntries, events, allAttendance, members, year);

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
      {isMember && <BrevetInvite />}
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
