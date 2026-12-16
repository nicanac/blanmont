import React from 'react';
import type { CalendarEvent } from '@/app/types';
import type { SessionUser } from '@/app/lib/auth/session-token';
import { loadSaturdayRideVoteData } from '@/app/lib/saturday-ride-loader';
import SaturdayRideSession from '@/app/features/saturday-ride/components/SaturdayRideSession';

/**
 * Saturday route vote under the poll, loaded after the page: the page puts it in a
 * `<Suspense fallback={null}>`, so its Firebase reads (settings, rides, votes) never hold the
 * vote. Nothing is reserved while it loads: most weekends have no vote, and a placeholder
 * for a block that never comes would push the page around. When it lands it develops in.
 */
export default async function SaturdayVoteSlot({
  weekendIsoDate,
  events,
  sessionUser,
  spaced = false,
}: {
  weekendIsoDate?: string;
  events: CalendarEvent[];
  sessionUser: SessionUser | null;
  /** No poll above it: leave the gap under the cartouche. */
  spaced?: boolean;
}): Promise<React.ReactElement | null> {
  const data = await loadSaturdayRideVoteData({ preferredDate: weekendIsoDate, events, sessionUser });
  // Shown when the back office opened it and at least one ride is up for a vote.
  if (!data.enabled || data.activeRides.length === 0) return null;

  return (
    <section
      aria-label="Vote du parcours du samedi"
      className={
        spaced
          ? 'sheet-reveal mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-6 lg:px-8'
          : 'sheet-reveal mx-auto max-w-7xl px-4 pb-10 sm:px-6 lg:px-8'
      }
    >
      <div className="space-y-10 rounded-md border border-line bg-white p-5 sm:p-8 dark:border-night-line dark:bg-night-2">
        {data.activeRides.map((ride) => (
          <SaturdayRideSession
            key={ride.id}
            ride={ride}
            traces={data.traces}
            votes={data.votes}
            candidateMeta={data.candidateMeta}
            returnPath="/sondage"
            headingLevel={2}
            showDedicatedLink
          />
        ))}
      </div>
    </section>
  );
}
