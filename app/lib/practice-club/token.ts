/**
 * The pass of a back-office practice (docs/brevet.md): which practice club this browser may enter, and until when.
 *
 * Signed with SESSION_SECRET under its own purpose, like every other cookie of the site. Checked without `await`
 * (node:crypto), because `getAdminDatabase()` is synchronous and asks on every call. Server only.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSessionSecret, SessionSecretMissingError } from '@/app/lib/auth/session-token';

export const PRACTICE_COOKIE = 'ccb_practice';
/** Sent by a tab that shows the practice club, with every request (app/lib/practice-club/tab.ts). */
export const PRACTICE_TAB_HEADER = 'x-ccb-practice-tab';
/** Set by proxy.ts on a page of the back office opened as a whole page while the pass is valid. */
export const PRACTICE_PAGE_HEADER = 'x-ccb-practice-page';
export const PRACTICE_MAX_AGE_SECONDS = 3 * 60 * 60;

const PURPOSE = 'ccb-practice.v1:';

export interface PracticePass {
  /** The practice club: a new one for each mission. */
  run: string;
  /** The officer who practises. */
  memberId: string;
  /** Mission, « epreuve » or « libre ». */
  course: string;
  /** Seconds since 1970. */
  exp: number;
}

const sign = (payload: string, secret: string): Buffer => createHmac('sha256', secret).update(PURPOSE + payload).digest();

export function signPass(pass: PracticePass): string {
  const secret = getSessionSecret();
  if (!secret) throw new SessionSecretMissingError();
  const payload = Buffer.from(JSON.stringify(pass)).toString('base64url');
  return `${payload}.${sign(payload, secret).toString('base64url')}`;
}

/** The pass, or null when it is absent, altered or out of date. */
export function readPass(token: string | null | undefined, now: number = Date.now()): PracticePass | null {
  const secret = getSessionSecret();
  const [payload, signature, extra] = (token ?? '').split('.');
  if (!secret || !payload || !signature || extra !== undefined) return null;
  const given = Buffer.from(signature, 'base64url');
  const wanted = sign(payload, secret);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  try {
    const pass = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as PracticePass;
    return typeof pass.run === 'string' && typeof pass.memberId === 'string' && pass.exp * 1000 > now ? pass : null;
  } catch {
    return null;
  }
}
