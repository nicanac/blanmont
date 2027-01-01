import type { ActivityLog } from '@/app/types/logging';

/** How far back the dashboard looks for members who never got in. */
export const BLOCKED_ACCESS_DAYS = 30;
/** A member reading their e-mail is not stuck yet. */
const GRACE_MS = 30 * 60_000;
/** Refused sign-ins that count as « stuck » for a member who never asked for a link. */
const MIN_FAILURES = 3;

const ASKED = new Set(['auth:activation_requested', 'auth:activation_rate_limited', 'auth:activation_email_failed']);
/** They are in, or the club already gave them a password: what came before no longer counts. */
const SETTLED = new Set(['auth:login_success', 'auth:password_set_by_admin']);

export interface BlockedMember {
  id: string;
  name: string;
  /** Password links asked for since they last got in. */
  requests: number;
  /** Refused sign-ins since they last got in. */
  failures: number;
  /** Last try, ISO 8601. */
  lastTryAt: string;
}

interface Directory {
  id: string;
  name: string;
  email?: string | null;
}

const normalize = (email: string | null | undefined): string => (email ?? '').trim().toLowerCase();

/**
 * Members who tried to get in and never did, from the activity journal: a password link asked for,
 * or several refused sign-ins, with no successful sign-in since. The last one to try comes first.
 *
 * Refused sign-ins carry only the e-mail typed, so they are matched to the directory; an unknown
 * address is left out (it may belong to someone outside the club).
 */
export function findBlockedMembers(
  logs: ReadonlyArray<ActivityLog>,
  members: ReadonlyArray<Directory>,
  nowMs: number = Date.now()
): BlockedMember[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const byEmail = new Map(members.filter((m) => normalize(m.email)).map((m) => [normalize(m.email), m]));
  const open = new Map<string, { requests: number; failures: number; last: number }>();

  const auth = logs.filter((l) => l.category === 'auth').sort((a, b) => a.timestampMs - b.timestampMs);
  for (const log of auth) {
    // An admin who sets a password is the user of that event: the member it is for is in the metadata.
    const key = log.metadata?.memberKey;
    const member =
      byId.get(typeof key === 'string' ? key : (log.user.userId ?? '')) ?? byEmail.get(normalize(log.user.userEmail));
    if (!member) continue;

    if (SETTLED.has(log.action)) {
      open.delete(member.id);
      continue;
    }
    const asked = ASKED.has(log.action);
    if (!asked && log.action !== 'auth:login_failure') continue;
    const entry = open.get(member.id) ?? { requests: 0, failures: 0, last: 0 };
    if (asked) entry.requests += 1;
    else entry.failures += 1;
    entry.last = log.timestampMs;
    open.set(member.id, entry);
  }

  return [...open]
    .filter(([, e]) => (e.requests > 0 || e.failures >= MIN_FAILURES) && nowMs - e.last >= GRACE_MS)
    .sort(([, a], [, b]) => b.last - a.last)
    .map(([id, e]) => ({
      id,
      name: byId.get(id)?.name ?? id,
      requests: e.requests,
      failures: e.failures,
      lastTryAt: new Date(e.last).toISOString(),
    }));
}
