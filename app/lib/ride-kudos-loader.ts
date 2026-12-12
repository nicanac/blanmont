/**
 * Server side of the « Coureur du jour » vote (app/lib/ride-kudos): who rode a ride, the votes
 * cast, and what one member sees of them. Admin SDK reads.
 */
import { getEventAttendance } from './firebase/attendance';
import { getRideKudos } from './firebase/ride-kudos';
import { pollRespondentsForRide } from './poll-attendance-loader';
import {
  rideKudosBallot,
  rideRiders,
  tallyRideKudos,
  type RideKudosBallot,
  type RideKudosResult,
  type RideKudosVote,
  type RideRider,
} from './ride-kudos';
import type { CalendarEvent } from '../types';

/** The riders of a ride: check-in list, completed by the « présent » poll answers (rideRiders). */
export async function loadRideRiders(
  event: Pick<CalendarEvent, 'id' | 'isoDate'>
): Promise<RideRider[]> {
  const [attendance, respondents] = await Promise.all([
    getEventAttendance(event.id),
    pollRespondentsForRide(event.isoDate),
  ]);
  return rideRiders(attendance, respondents);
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
}

/** Builds a member's view of a ride's vote from its riders and votes (pure). */
export function rideKudosView(
  memberId: string,
  riders: readonly RideRider[],
  votes: readonly RideKudosVote[],
  open: boolean
): RideKudosView {
  const ballot = open ? rideKudosBallot(memberId, riders, votes) : null;
  const result = ballot && !ballot.mine ? null : tallyRideKudos(votes);
  return { open, ballot, result };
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
