import React from 'react';
import type { Metadata } from 'next';
import { getActiveWeekendPoll, getPollResponses, getMembers } from '../lib/firebase';
import { getCalendarEvents } from '../lib/firebase/calendar';
import { anonymizePollResponses, weekendTraces } from '../lib/poll-share';
import { withTraceRoutes } from '../lib/trace-route';
import { getSessionUser } from '../lib/auth/session';
import { withLivePhotos } from '../lib/avatar';
import { loadSaturdayRideVoteData } from '../lib/saturday-ride-loader';
import WeekendPollView from '../features/sondage/components/WeekendPollView';

// Reading the session cookie makes this page dynamic: the weekend trace is for members only (#252).

export const metadata: Metadata = {
  title: 'Sondage du week-end | CC Saint-Martin Blanmont',
  description:
    'Indiquez vos créneaux et votre groupe de niveau pour les sorties vélo du week-end au départ de Blanmont.',
};

export default async function SondagePage(): Promise<React.ReactElement> {
  const [activePoll, members, events, sessionUser] = await Promise.all([
    getActiveWeekendPoll(),
    getMembers(),
    getCalendarEvents(),
    getSessionUser(),
  ]);
  // Responses and the trace previews (Garmin course / GPX, cached 1 h) load in parallel.
  // Guests never receive the traces: they are left out on the server, not hidden in the view.
  const [allResponses, traces, saturdayVoteData] = await Promise.all([
    activePoll ? getPollResponses(activePoll.id) : Promise.resolve([]),
    activePoll && sessionUser
      ? withTraceRoutes(weekendTraces(events, activePoll.weekendIsoDate))
      : Promise.resolve([]),
    loadSaturdayRideVoteData({
      preferredDate: activePoll?.weekendIsoDate,
      events,
      sessionUser,
    }),
  ]);
  // Names, photos and comments are for signed-in members; guests only get the counts.
  // The photo stored with a vote is a copy from the login cookie (often the default avatar): show the member's current one.
  const responses = sessionUser ? withLivePhotos(allResponses, members) : anonymizePollResponses(allResponses);
  const saturdayVote =
    saturdayVoteData.enabled && saturdayVoteData.activeRides.length > 0 ? saturdayVoteData : null;

  // The view prints the vote inside the page cartouche (SheetHeader), then the stats below.
  // Never pass full `members` records (emails, phones, ICE, bloodGroup) into client RSC props.
  return (
    <main className="min-h-screen bg-paper dark:bg-night transition-colors duration-200">
      <WeekendPollView
        poll={activePoll}
        responses={responses}
        members={[]}
        traces={traces}
        saturdayVote={saturdayVote}
      />
    </main>
  );
}
