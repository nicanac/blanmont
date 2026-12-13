/**
 * Server side of the « Coureur du jour » vote (app/lib/ride-kudos): who rode a ride, the votes
 * cast, and what one member sees of them. Admin SDK reads.
 */
import { isRealPhotoUrl } from './avatar';
import { getEventAttendance } from './firebase/attendance';
import { getMembers } from './firebase/members';
import { getRideKudos } from './firebase/ride-kudos';
import { pollRespondentsForRide } from './poll-attendance-loader';
import { withMemberIds } from './ride-members';
import {
  rideKudosBallot,
  rideRiders,
  tallyRideKudos,
  withWinnerPhotos,
  type RideKudosBallot,
  type RideKudosResult,
  type RideKudosVote,
  type RideRider,
} from './ride-kudos';
import type { CalendarEvent } from '../types';

/**
 * The riders of a ride: check-in list, completed by the « présent » poll answers (rideRiders),
 * under `/members` ids (sheet check-ins re-keyed, app/lib/ride-members), with each member's
 * current photo (real photos only) for the rider-of-the-day avatar.
 */
export async function loadRideRiders(
  event: Pick<CalendarEvent, 'id' | 'isoDate'>
): Promise<RideRider[]> {
  const [attendance, respondents, members] = await Promise.all([
    getEventAttendance(event.id),
    pollRespondentsForRide(event.isoDate),
    getMembers(),
  ]);
  const photoById = new Map(members.map((m) => [m.id, m.photoUrl]));
  return rideRiders(withMemberIds(attendance, members), respondents).map((r) => {
    const photoUrl = photoById.get(r.memberId);
    return isRealPhotoUrl(photoUrl) ? { ...r, photoUrl: photoUrl.trim() } : r;
  });
}

/** What a member sees of a ride's vote. */
export interface RideKudosView {
  /** True while the vote is open (the ride's review window). */
  open: boolean;
  /** The member's ballot: null when the vote is closed, they did not ride, or rode alone. */
  ballot: RideKudosBallot | null;
  /**
   * The count so far: shown once the member voted, when they cannot vote, or after the window.
   * Hidden before their own vote so the early leader does not steer it. Null without any vote.
   */
  result: RideKudosResult | null;
  /**
   * True when the member is one of the ride's riders (check-in list or poll, rideRiders). The
   * drawer tells a member who is not why there is no ballot, instead of showing nothing.
   */
  rider: boolean;
}

/** Builds a member's view of a ride's vote from its riders and votes (pure). */
export function rideKudosView(
  memberId: string,
  riders: readonly RideRider[],
  votes: readonly RideKudosVote[],
  open: boolean
): RideKudosView {
  const ballot = open ? rideKudosBallot(memberId, riders, votes) : null;
  const result = ballot && !ballot.mine ? null : withWinnerPhotos(tallyRideKudos(votes), riders);
  const rider = Boolean(memberId) && riders.some((r) => r.memberId === memberId);
  return { open, ballot, result, rider };
}

/** A member's view of a ride's vote (reads the riders and the votes). */
export async function loadRideKudosView(
  event: Pick<CalendarEvent, 'id' | 'isoDate'>,
  memberId: string,
  open: boolean
): Promise<RideKudosView> {
  const [riders, votes] = await Promise.all([loadRideRiders(event), getRideKudos(event.id)]);
  return rideKudosView(memberId, riders, votes, open);
}
