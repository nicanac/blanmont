import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getActiveWeekendPoll, getPollResponses, getMembers } from '../lib/firebase';
import { getCalendarEvents } from '../lib/firebase/calendar';
import { anonymizePollResponses, weekendTraces } from '../lib/poll-share';
import { canDrawTraceRoute, withTraceRoutes } from '../lib/trace-route';
import { getSessionUser } from '../lib/auth/session';
import { withLivePhotos } from '../lib/avatar';
import WeekendPollView from '../features/sondage/components/WeekendPollView';
import SaturdayVoteSlot from '../features/sondage/components/SaturdayVoteSlot';

// Reading the session cookie makes this page dynamic: the weekend trace is for members only (#252).

export const metadata: Metadata = {
  title: 'Sondage du week-end',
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
  const allResponses = activePoll ? await getPollResponses(activePoll.id) : [];

  // Guests never receive the traces: they are left out on the server, not hidden in the view.
  // Their links are known at once (group GPX links, share message). Their maps come from
  // Garmin, Komoot or a GPX file, which can take seconds: that work starts now and streams in
  // behind a skeleton, so it never holds the vote.
  const traces =
    activePoll && sessionUser
      ? weekendTraces(events, activePoll.weekendIsoDate).map((t) => ({
          ...t,
          drawable: canDrawTraceRoute(t.url),
        }))
      : [];
  const traceRoutes = traces.some((t) => t.drawable)
    ? withTraceRoutes(traces).catch(() => traces) // never throws today; a failure keeps the links
    : null;

  // Names, photos and comments are for signed-in members; guests only get the counts.
  // The photo stored with a vote is a copy from the login cookie (often the default avatar): show the member's current one.
  const responses = sessionUser ? withLivePhotos(allResponses, members) : anonymizePollResponses(allResponses);

  // The view prints the vote inside the page cartouche (SheetHeader), then the stats below.
  // Never pass full `members` records (emails, phones, ICE, bloodGroup) into client RSC props.
  return (
    <div className="min-h-screen bg-paper dark:bg-night transition-colors duration-200">
      <WeekendPollView
        poll={activePoll}
        responses={responses}
        members={[]}
        traces={traces}
        traceRoutes={traceRoutes}
        saturdayVote={
          <Suspense fallback={null}>
            <SaturdayVoteSlot
              weekendIsoDate={activePoll?.weekendIsoDate}
              events={events}
              sessionUser={sessionUser}
              spaced={!activePoll}
            />
          </Suspense>
        }
      />
    </div>
  );
}
