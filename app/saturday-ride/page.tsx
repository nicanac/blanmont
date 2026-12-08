import React, { Suspense } from 'react';
import { getMembers, getTraces, getActiveRides, getVotes } from '../lib/firebase';
import SaturdayRideView from '../features/saturday-ride/components/SaturdayRideView';
import { Vote } from '../types';
import { Spinner } from '../components/ui/Spinner';

// Revalidate every minute to show fresh votes
export const revalidate = 60;

function SaturdayRideLoading(): React.ReactElement {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-8 text-center bg-paper dark:bg-night">
      <div className="space-y-4">
        <Spinner size="lg" />
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
          Chargement des parcours et votes du samedi...
        </p>
      </div>
    </div>
  );
}

/**
 * Saturday Ride Voting Page.
 * Aggregates all data needed for the voting interface: members, all traces, active rides, and current votes.
 * Wraps the interactive `SaturdayRideView` client component.
 * Revalidates every 60 seconds.
 */
export default async function SaturdayRidePage(): Promise<React.ReactElement> {
  const [traces, members, activeRides] = await Promise.all([
    getTraces(),
    getMembers(),
    getActiveRides(),
  ]);

  // Fetch votes for all active rides
  const allVotes: Vote[] = [];
  await Promise.all(
    activeRides.map(async (ride) => {
      const rideVotes = await getVotes(ride.id);
      allVotes.push(...rideVotes);
    })
  );

  // Project to minimal role/identity DTO so public ISR HTML never exposes member emails, phones, ICE or bloodGroup.
  const publicMembers = members.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    bio: '',
    photoUrl: '',
  }));

  return (
    <Suspense fallback={<SaturdayRideLoading />}>
      <SaturdayRideView
        traces={traces}
        members={publicMembers}
        activeRides={activeRides}
        votes={allVotes}
      />
    </Suspense>
  );
}
