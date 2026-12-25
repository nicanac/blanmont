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
import { rideKudosView, rideRiders, type RideKudosView, type RideRider } from './ride-kudos';
import type { CalendarEvent } from '../types';

export { rideKudosView, type RideKudosView };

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

/** A member's view of a ride's vote (reads the riders and the votes). */
export async function loadRideKudosView(
  event: Pick<CalendarEvent, 'id' | 'isoDate'>,
  memberId: string,
  open: boolean
): Promise<RideKudosView> {
  const [riders, votes] = await Promise.all([loadRideRiders(event), getRideKudos(event.id)]);
  return rideKudosView(memberId, riders, votes, open);
}
