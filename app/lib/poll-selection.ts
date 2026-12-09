/**
 * Which weekend poll the club sees, and which ones a new poll replaces.
 *
 * Pure helpers (no database): `app/lib/firebase/polls.ts` reads and writes, these decide.
 * A poll's votes live under its own id, so a poll starts empty by construction; what went
 * wrong was showing an OLD poll (and its voters) in place of the new one, so:
 *  - a poll only counts while its weekend is not over (Saturday and Sunday),
 *  - when several are open for the same weekend the newest wins,
 *  - an expired poll is never shown as a fallback ("no poll yet" is shown instead).
 */
import type { WeekendPoll } from '@/app/types';

/** Today's date in the club's time zone (YYYY-MM-DD); the servers run in UTC. */
export function brusselsTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** `iso` (YYYY-MM-DD) moved by `days`, calendar arithmetic only (no time zone). */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** True while the poll's weekend is not over: its Saturday and the Sunday after. */
export function isWeekendCurrent(weekendIsoDate: string, todayIso: string): boolean {
  return addDaysIso(weekendIsoDate, 1) >= todayIso;
}

/**
 * The poll to show: the open poll of the nearest current weekend; among polls of that
 * weekend, the most recently created. Null when none is open for a weekend still to come
 * or in progress: a finished weekend's poll is never put back in front of the club.
 */
export function pickActivePoll(polls: readonly WeekendPoll[], todayIso: string): WeekendPoll | null {
  const current = polls.filter(
    (p) => p.status === 'active' && isWeekendCurrent(p.weekendIsoDate, todayIso)
  );
  if (current.length === 0) return null;
  return [...current].sort(
    (a, b) =>
      a.weekendIsoDate.localeCompare(b.weekendIsoDate) ||
      (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
  )[0];
}

/**
 * The poll that holds a weekend's votes, whatever today is (the calendar's riders, the
 * Pointage Express pre-check, ride reviews read it before, during and after the weekend).
 * Creating an active poll closes the other polls of its weekend (`pollsReplacedBy`), so the
 * replaced ones keep their old votes: the poll the club voted on is the open one, else the
 * newest. Drafts never held votes and are skipped. Null when the weekend has no such poll.
 */
export function pickWeekendPoll(
  polls: readonly WeekendPoll[],
  weekendIsoDate: string
): WeekendPoll | null {
  const rank = (p: WeekendPoll): number => (p.status === 'active' ? 0 : 1);
  return (
    polls
      .filter((p) => p.weekendIsoDate === weekendIsoDate && p.status !== 'draft')
      .sort((a, b) => rank(a) - rank(b) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0] ??
    null
  );
}

/**
 * The next available weekend poll for admin management:
 * 1. The active current poll (`pickActivePoll`), if one exists.
 * 2. Otherwise the nearest upcoming `draft` poll whose weekend is not yet over
 *    (most recently created wins ties).
 * Returns null if no current active or draft poll exists.
 */
export function pickNextAvailablePoll(
  polls: readonly WeekendPoll[],
  todayIso: string
): WeekendPoll | null {
  const active = pickActivePoll(polls, todayIso);
  if (active) return active;

  const drafts = polls.filter(
    (p) => p.status === 'draft' && isWeekendCurrent(p.weekendIsoDate, todayIso)
  );
  if (drafts.length === 0) return null;
  return [...drafts].sort(
    (a, b) =>
      a.weekendIsoDate.localeCompare(b.weekendIsoDate) ||
      (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
  )[0];
}

/** Direct admin href to the given poll, or the polls overview when none is available. */
export function nextPollAdminHref(poll: Pick<WeekendPoll, 'id'> | null): string {
  return poll ? `/admin/sondages/${poll.id}` : '/admin/sondages';
}

/**
 * Ids of the open polls a newly created poll replaces: every other open poll for the same
 * weekend, and every open poll of a weekend that is already over. A poll of the weekend in
 * progress or of a later weekend (prepared ahead) stays open.
 */
export function pollsReplacedBy(
  polls: readonly Pick<WeekendPoll, 'id' | 'status' | 'weekendIsoDate'>[],
  created: Pick<WeekendPoll, 'id' | 'status' | 'weekendIsoDate'>,
  todayIso: string
): string[] {
  if (created.status !== 'active') return [];
  return polls
    .filter(
      (p) =>
        p.id !== created.id &&
        p.status === 'active' &&
        (p.weekendIsoDate === created.weekendIsoDate || !isWeekendCurrent(p.weekendIsoDate, todayIso))
    )
    .map((p) => p.id);
}
