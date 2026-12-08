'use server';

import { revalidatePath } from 'next/cache';
import { createRide, submitVote } from '../lib/firebase';
import { getSaturdayRideSettings } from '../lib/firebase/saturday-ride-settings';
import { CreateRideSchema, SubmitVoteSchema, safeValidate } from '../lib/validation';
import { requireAdminSession, getSessionUser } from '../lib/auth/session';
import { recordActivity } from '../lib/logging/activityLogger';

/**
 * Server Action to propose a new Saturday Ride.
 *
 * @param date - The date of the ride.
 * @param traceIds - The list of candidate traces.
 */
export async function createRideAction(date: string, traceIds: string[]) {
  const admin = await requireAdminSession();
  const validation = safeValidate(CreateRideSchema, { date, traceIds });

  if (!validation.success) {
    throw new Error(
      `Validation failed: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join(', ')}`
    );
  }

  await createRide(validation.data.date, validation.data.traceIds);

  await recordActivity({
    category: 'admin',
    action: 'admin:saturday_ride_created',
    title: `Proposition de sortie du samedi pour le ${date}`,
    severity: 'info',
    user: {
      isAuthenticated: true,
      userId: admin.id,
      userName: admin.name,
      userEmail: admin.email,
      role: admin.role,
    },
    metadata: { date, traceIds: validation.data.traceIds },
  });

  revalidatePath('/saturday-ride');
  revalidatePath('/sondage');
}

/**
 * Server Action to submit a member's vote for a ride.
 *
 * @param rideId - The ride ID.
 * @param memberId - The member ID.
 * @param traceId - The selected trace ID.
 */
export async function submitVoteAction(rideId: string, memberId: string, traceId: string) {
  const session = await getSessionUser();
  if (!session) {
    throw new Error('Non authentifié. Veuillez vous connecter.');
  }
  if (session.id !== memberId && !session.isAdmin) {
    throw new Error('Action non autorisée pour ce membre.');
  }

  const settings = await getSaturdayRideSettings();
  if (!settings.enabled) {
    throw new Error('Le vote de parcours est actuellement désactivé.');
  }

  const validation = safeValidate(SubmitVoteSchema, { rideId, memberId, traceId });

  if (!validation.success) {
    throw new Error(
      `Validation failed: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join(', ')}`
    );
  }

  await submitVote(validation.data.rideId, validation.data.memberId, validation.data.traceId);

  await recordActivity({
    category: 'participation',
    action: 'participation:saturday_vote',
    title: `Vote enregistré pour la sortie du samedi`,
    severity: 'info',
    user: {
      isAuthenticated: Boolean(session),
      userId: session?.id || memberId,
      userName: session?.name || 'Membre',
      userEmail: session?.email || null,
      role: session?.role || ['Member'],
    },
    metadata: { rideId, memberId, traceId },
  });

  revalidatePath('/saturday-ride');
  revalidatePath('/sondage');
}
