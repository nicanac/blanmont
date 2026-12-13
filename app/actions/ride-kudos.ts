'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '../lib/auth/session';
import { getCalendarEvents } from '../lib/firebase/calendar';
import { getRideKudos, setRideKudosVote } from '../lib/firebase/ride-kudos';
import { getRideReviewSettings } from '../lib/firebase/ride-review-settings';
import { recordActivity } from '../lib/logging/activityLogger';
import { inRideReviewWindow } from '../lib/ride-review';
import { loadRideRiders, rideKudosView, type RideKudosView } from '../lib/ride-kudos-loader';
import { SubmitRideKudosSchema, safeValidate, type SubmitRideKudosInput } from '../lib/validation';
import { getBrusselsTodayIso } from '../utils/date';

const CLOSED_VIEW: RideKudosView = { open: false, ballot: null, result: null, rider: false };

/** Is the ride's vote still open today (its review window, closing weekday in /admin/settings)? */
async function voteOpen(isoDate: string): Promise<boolean> {
  const { closeWeekday } = await getRideReviewSettings();
  return inRideReviewWindow(isoDate, getBrusselsTodayIso(), closeWeekday);
}

/**
 * Server Action: the « Coureur du jour » vote of a ride as the signed-in member sees it, for the
 * calendar drawer (the calendar page is cached, so this is read when the drawer opens).
 * Nothing for guests or an unknown ride.
 */
export async function getRideKudosAction(eventId: string): Promise<RideKudosView> {
  const session = await getSessionUser();
  if (!session || !eventId) return CLOSED_VIEW;
  try {
    const event = (await getCalendarEvents()).find((e) => e.id === eventId);
    if (!event) return CLOSED_VIEW;
    const [open, riders, votes] = await Promise.all([
      voteOpen(event.isoDate),
      loadRideRiders(event),
      getRideKudos(event.id),
    ]);
    return rideKudosView(session.id, riders, votes, open);
  } catch (error) {
    console.error('Failed to load the rider-of-the-day vote:', error);
    return CLOSED_VIEW;
  }
}

export type SubmitRideKudosResult =
  | { ok: true; updated: boolean; view: RideKudosView }
  | { ok: false; message: string };

/**
 * Server Action: casts or changes the signed-in member's « Coureur du jour » vote. Only a member
 * who rode the ride, during its review window, for another rider of that ride.
 */
export async function submitRideKudosAction(
  input: SubmitRideKudosInput
): Promise<SubmitRideKudosResult> {
  const session = await getSessionUser();
  if (!session) return { ok: false, message: 'Connectez-vous pour voter.' };

  const validation = safeValidate(SubmitRideKudosSchema, input);
  if (!validation.success) {
    return { ok: false, message: validation.errors[0]?.message ?? 'Vote invalide.' };
  }
  const { eventId, nomineeId, reasons, note } = validation.data;
  if (nomineeId === session.id) {
    return { ok: false, message: 'Votez pour un autre coureur que vous.' };
  }

  try {
    const event = (await getCalendarEvents()).find((e) => e.id === eventId);
    if (!event) return { ok: false, message: 'Cette sortie n’existe plus.' };
    if (!(await voteOpen(event.isoDate))) {
      return { ok: false, message: 'Le vote de cette sortie est clos.' };
    }

    const [riders, votes] = await Promise.all([loadRideRiders(event), getRideKudos(event.id)]);
    if (!riders.some((r) => r.memberId === session.id)) {
      return { ok: false, message: 'Seuls les coureurs de la sortie votent.' };
    }
    const nominee = riders.find((r) => r.memberId === nomineeId);
    if (!nominee) return { ok: false, message: 'Ce coureur n’a pas roulé cette sortie.' };

    const updated = votes.some((v) => v.voterId === session.id);
    const saved = await setRideKudosVote(event.id, {
      voterId: session.id,
      nomineeId: nominee.memberId,
      nomineeName: nominee.name,
      reasons,
      ...(note ? { note } : {}),
    });

    await recordActivity({
      category: 'participation',
      action: 'participation:ride_kudos_voted',
      title: `Coureur du jour : ${session.name} a voté pour ${nominee.name}`,
      severity: 'info',
      user: {
        isAuthenticated: true,
        userId: session.id,
        userName: session.name,
        userEmail: session.email,
        role: session.role,
      },
      metadata: { eventId: event.id, nomineeId: nominee.memberId, reasons, updated },
    }).catch((error) => console.error('Rider-of-the-day vote not logged:', error));

    revalidatePath('/');
    const nextVotes = [...votes.filter((v) => v.voterId !== session.id), saved];
    return { ok: true, updated, view: rideKudosView(session.id, riders, nextVotes, true) };
  } catch (error) {
    console.error('Failed to save the rider-of-the-day vote:', error);
    return { ok: false, message: 'Votre vote n’a pas pu être enregistré.' };
  }
}
