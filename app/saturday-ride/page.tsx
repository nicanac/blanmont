import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import HeartbeatLoader from '../components/brand/HeartbeatLoader';
import { getSessionUser } from '../lib/auth/session';
import { loadSaturdayRideVoteData } from '../lib/saturday-ride-loader';
import SaturdayRideView from '../features/saturday-ride/components/SaturdayRideView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Vote de la sortie du samedi | CC Saint-Martin Blanmont',
  description:
    'Comparez le parcours prévu et son alternative pour la prochaine sortie du samedi au départ de Blanmont.',
};

/**
 * Saturday Ride Voting Page.
 * Loads the next Saturday ride candidates (linked trace + alternative) or active RTDB rides,
 * strips member identifiers for unauthenticated visitors, and renders `SaturdayRideView`.
 */
export default async function SaturdayRidePage(): Promise<React.ReactElement> {
  const sessionUser = await getSessionUser();
  const data = await loadSaturdayRideVoteData({ sessionUser });

  return (
    <main className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <Suspense fallback={<HeartbeatLoader label="Chargement des parcours et votes du samedi…" />}>
        <SaturdayRideView
          traces={data.traces}
          activeRides={data.activeRides}
          votes={data.votes}
          enabled={data.enabled}
          candidateMeta={data.candidateMeta}
        />
      </Suspense>
    </main>
  );
}
