import { SaturdayRide, Vote } from '../../types';
import {
  isMockMode,
  getFirebaseDatabase,
  ref,
  get,
  set,
  update,
  snapshotToArray,
} from './client';

/**
 * Fetches all active rides (status = 'Voting').
 */
export const getActiveRides = async (): Promise<SaturdayRide[]> => {
  if (isMockMode) {
    return [{ id: 'mock-ride', date: '2024-05-18', candidateTraceIds: ['1'], status: 'Voting' }];
  }

  try {
    let snapshot;
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      snapshot = await db.ref('saturday-rides').once('value');
    } else {
      const db = getFirebaseDatabase();
      const ridesRef = ref(db, 'saturday-rides');
      snapshot = await get(ridesRef);
    }

    if (!snapshot.exists()) return [];

    const allRides = snapshotToArray<SaturdayRide>(snapshot);

    // Filter for voting rides and sort by date
    return allRides
      .filter((ride) => ride.status === 'Voting')
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    console.error('Failed to get active rides:', error);
    return [];
  }
};

/**
 * Fetches all rides.
 */
export const getAllRides = async (): Promise<SaturdayRide[]> => {
  if (isMockMode) {
    return [{ id: 'mock-ride', date: '2024-05-18', candidateTraceIds: ['1'], status: 'Voting' }];
  }

  try {
    let snapshot;
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      snapshot = await db.ref('saturday-rides').once('value');
    } else {
      const db = getFirebaseDatabase();
      const ridesRef = ref(db, 'saturday-rides');
      snapshot = await get(ridesRef);
    }

    if (!snapshot || !snapshot.exists()) return [];

    const allRides = snapshotToArray<SaturdayRide>(snapshot);

    return allRides.sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    console.error('Failed to get all rides:', error);
    return [];
  }
};

/**
 * Creates a new Saturday ride.
 */
export const createRide = async (date: string, traceIds: string[]): Promise<void> => {
  if (isMockMode) {
    console.log('Mock create ride:', { date, traceIds });
    return;
  }

  try {
    const newId = `ride_${Date.now()}`;
    const payload = {
      date,
      candidateTraceIds: traceIds,
      status: 'Voting',
      createdAt: new Date().toISOString(),
    };
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      await getAdminDatabase().ref(`saturday-rides/${newId}`).set(payload);
    } else {
      const db = getFirebaseDatabase();
      const rideRef = ref(db, `saturday-rides/${newId}`);
      await set(rideRef, payload);
    }
  } catch (error) {
    console.error('Failed to create ride:', error);
    throw error;
  }
};

/**
 * Updates a ride's status or selected trace.
 */
export const updateRide = async (
  rideId: string,
  data: { status?: string; selectedTraceId?: string }
): Promise<void> => {
  if (isMockMode) {
    console.log('Mock update ride:', { rideId, data });
    return;
  }

  try {
    const payload = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      await getAdminDatabase().ref(`saturday-rides/${rideId}`).update(payload);
    } else {
      const db = getFirebaseDatabase();
      const rideRef = ref(db, `saturday-rides/${rideId}`);
      await update(rideRef, payload);
    }
  } catch (error) {
    console.error('Failed to update ride:', error);
    throw error;
  }
};

/**
 * Fetches all votes for a specific ride.
 */
export const getVotes = async (rideId: string): Promise<Vote[]> => {
  if (isMockMode) {
    return [];
  }

  try {
    let snapshot;
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      snapshot = await db.ref('votes').once('value');
    } else {
      const db = getFirebaseDatabase();
      const votesRef = ref(db, 'votes');
      snapshot = await get(votesRef);
    }

    if (!snapshot || !snapshot.exists()) return [];

    const allVotes = snapshotToArray<Vote>(snapshot);

    return allVotes.filter((vote) => vote.rideId === rideId);
  } catch (error) {
    console.error('Failed to get votes:', error);
    return [];
  }
};

/**
 * Fetches all votes across all rides.
 */
export const getAllVotes = async (): Promise<Vote[]> => {
  if (isMockMode) {
    return [];
  }

  try {
    let snapshot;
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      snapshot = await db.ref('votes').once('value');
    } else {
      const db = getFirebaseDatabase();
      const votesRef = ref(db, 'votes');
      snapshot = await get(votesRef);
    }

    if (!snapshot || !snapshot.exists()) return [];

    return snapshotToArray<Vote>(snapshot);
  } catch (error) {
    console.error('Failed to get all votes:', error);
    return [];
  }
};

/**
 * Submits or updates a member's vote for a ride.
 */
export const submitVote = async (
  rideId: string,
  memberId: string,
  traceId: string
): Promise<void> => {
  if (isMockMode) {
    console.log('Mock submit vote:', { rideId, memberId, traceId });
    return;
  }

  try {
    // Check for existing vote
    const votes = await getVotes(rideId);
    const existingVote = votes.find((v) => v.memberId === memberId);

    if (existingVote) {
      const payload = {
        traceId,
        updatedAt: new Date().toISOString(),
      };
      if (typeof window === 'undefined') {
        const { getAdminDatabase } = await import('./admin');
        await getAdminDatabase().ref(`votes/${existingVote.id}`).update(payload);
      } else {
        const db = getFirebaseDatabase();
        const voteRef = ref(db, `votes/${existingVote.id}`);
        await update(voteRef, payload);
      }
    } else {
      const newId = `vote_${Date.now()}`;
      const payload = {
        rideId,
        memberId,
        traceId,
        createdAt: new Date().toISOString(),
      };
      if (typeof window === 'undefined') {
        const { getAdminDatabase } = await import('./admin');
        await getAdminDatabase().ref(`votes/${newId}`).set(payload);
      } else {
        const db = getFirebaseDatabase();
        const voteRef = ref(db, `votes/${newId}`);
        await set(voteRef, payload);
      }
    }
  } catch (error) {
    console.error('Failed to submit vote:', error);
    throw error;
  }
};

/**
 * Deletes a vote.
 */
export const deleteVote = async (voteId: string): Promise<void> => {
  if (isMockMode) {
    console.log('Mock delete vote:', voteId);
    return;
  }

  try {
    if (typeof window === 'undefined') {
      const { getAdminDatabase } = await import('./admin');
      await getAdminDatabase().ref(`votes/${voteId}`).set(null);
    } else {
      const db = getFirebaseDatabase();
      const voteRef = ref(db, `votes/${voteId}`);
      await set(voteRef, null);
    }
  } catch (error) {
    console.error('Failed to delete vote:', error);
    throw error;
  }
};
