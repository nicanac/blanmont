import { isRealPhotoUrl } from '@/app/lib/avatar';
import { getAllAttendance, getAllWeekendPolls, getFeedbackByMember, getMember, getPollResponses } from '@/app/lib/firebase';
import { isPwaEnabled } from '@/app/lib/pwa/config';
import { isPushEnabled } from '@/app/lib/push/config';
import { realStepsOf, type RealStep } from './real-steps';

/** Polls looked at for a first answer: a newcomer answers one of the last ones. */
const POLLS = 6;

/** Whether this member has a device that receives notifications; null when the site sends none. */
async function hasDevice(memberId: string): Promise<boolean | null> {
  if (!isPushEnabled()) return null;
  try {
    const { listSubscriptions } = await import('@/app/lib/push/store');
    return (await listSubscriptions(memberId)).length > 0;
  } catch (error) {
    console.error('Failed to read the devices of a member:', error);
    return null;
  }
}

/** Server only. What this member already did on the real site. */
export async function loadRealSteps(memberId: string): Promise<RealStep[]> {
  const [member, attendance, reviews, polls, notified] = await Promise.all([
    getMember(memberId),
    getAllAttendance(),
    getFeedbackByMember(memberId),
    getAllWeekendPolls(),
    hasDevice(memberId),
  ]);
  const latest = [...polls].sort((a, b) => b.weekendIsoDate.localeCompare(a.weekendIsoDate)).slice(0, POLLS);
  const responses = await Promise.all(latest.map((p) => getPollResponses(p.id)));
  return realStepsOf({
    profile: member ?? {},
    hasRealPhoto: isRealPhotoUrl(member?.photoUrl),
    answeredPoll: responses.flat().some((r) => r.memberId === memberId),
    checkedIn: attendance.some((a) => a.members[memberId] !== undefined),
    reviewed: reviews.length > 0,
    notified,
    installable: isPwaEnabled(),
  });
}
