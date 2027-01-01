/**
 * Server-side sending of the "choose your password" email.
 *
 * With an SMTP server configured, the site sends it itself and the link opens /auth/action
 * (./site-password-email). Without one, or when that send fails, Firebase sends its own email
 * (password reset template), described below.
 *
 * Why on the server: the browser call used to pass `${window.location.origin}/login` as continue URL.
 * blanmont.vercel.app is not an authorized domain of the Firebase project, so Firebase answered
 * UNAUTHORIZED_DOMAIN, the page swallowed the error and no member ever got the email.
 * Here every failure is visible to the caller (and logged), and a refused continue URL is
 * retried without one: the email always goes out, the link then opens Firebase's own page
 * (or the action URL set in the email template) instead of coming back to the site.
 *
 * Uses the public Identity Toolkit REST endpoint with the web API key, exactly like the
 * Firebase client SDK. Honours FIREBASE_AUTH_EMULATOR_HOST for local tests.
 */

import { assertNotSimulating } from './simulation-guard';
import { loginUrlAfterPassword, safeRedirectPath } from './safe-redirect';
import { isPractising } from '@/app/lib/practice-club/mode';
import { recordMail } from '@/app/lib/mail/journal';
import { mailConfigured, readSmtpConfig } from '@/app/lib/mail/send';
import { sendSitePasswordEmail } from './site-password-email';

export type PasswordEmailFailure = 'rate_limited' | 'not_configured' | 'failed';

export type PasswordEmailResult =
  | {
      sent: true;
      /** Continue URL Firebase accepted, or null when the email went out without one. */
      continueUrl: string | null;
      /** Firebase error code that made us drop the continue URL (domain not authorized). */
      continueUrlRefused?: string;
    }
  | { sent: false; reason: PasswordEmailFailure; code: string };

/** Firebase codes meaning "the continue URL is the problem, the email itself is fine". */
const CONTINUE_URL_REFUSED = /UNAUTHORIZED_DOMAIN|INVALID_CONTINUE_URI|MISSING_CONTINUE_URI|UNAUTHORIZED_CONTINUE_URI/;
/** Firebase codes meaning "too many emails for now". */
const RATE_LIMITED = /RESET_PASSWORD_EXCEED_LIMIT|TOO_MANY_ATTEMPTS_TRY_LATER|QUOTA_EXCEEDED/;

const REQUEST_TIMEOUT_MS = 10_000;

function identityToolkitBase(): string {
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  return emulator
    ? `http://${emulator}/identitytoolkit.googleapis.com/v1`
    : 'https://identitytoolkit.googleapis.com/v1';
}

async function requestResetEmail(
  apiKey: string,
  email: string,
  continueUrl: string | null
): Promise<{ ok: true } | { ok: false; code: string }> {
  await assertNotSimulating(); // « Voir en tant que… »: no e-mail leaves the site while simulating
  const response = await fetch(`${identityToolkitBase()}/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestType: 'PASSWORD_RESET',
      email,
      ...(continueUrl ? { continueUrl } : {}),
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (response.ok) return { ok: true };
  const body = (await response.json().catch(() => null)) as { error?: { message?: unknown } } | null;
  const message = body?.error?.message;
  return { ok: false, code: typeof message === 'string' && message ? message : `HTTP_${response.status}` };
}

/**
 * Emails the password link to `email` (the account must exist): from the site, else from Firebase.
 * Never throws: network errors come back as `{ sent: false, reason: 'failed' }`.
 */
export async function sendPasswordSetupEmail(
  email: string,
  continueUrl: string | null
): Promise<PasswordEmailResult> {
  if (isPractising()) return { sent: true, continueUrl };

  const siteSends = mailConfigured();
  if (siteSends) {
    const outcome = await sendSitePasswordEmail(email, continueUrl);
    if (outcome === 'sent') return { sent: true, continueUrl };
    if (outcome === 'rate_limited') return { sent: false, reason: 'rate_limited', code: 'SITE_EMAIL_LIMIT' };
  }

  // The site could not send it, by either of its services: the journal says that Firebase did.
  const sentByFirebase = async (): Promise<void> => {
    if (siteSends) await recordMail({ kind: 'password', ref: email, outcome: 'sent_by_firebase', recipients: 1 });
  };

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) return { sent: false, reason: 'not_configured', code: 'MISSING_API_KEY' };

  try {
    const first = await requestResetEmail(apiKey, email, continueUrl);
    if (first.ok) {
      await sentByFirebase();
      return { sent: true, continueUrl };
    }

    let failure = first.code;
    if (continueUrl && CONTINUE_URL_REFUSED.test(first.code)) {
      // The site's domain is not in Firebase's authorized domains: send the email anyway.
      const retry = await requestResetEmail(apiKey, email, null);
      if (retry.ok) {
        await sentByFirebase();
        return { sent: true, continueUrl: null, continueUrlRefused: first.code };
      }
      failure = retry.code;
    }
    return { sent: false, reason: RATE_LIMITED.test(failure) ? 'rate_limited' : 'failed', code: failure };
  } catch (error) {
    return { sent: false, reason: 'failed', code: error instanceof Error ? error.name : 'UNKNOWN' };
  }
}

/**
 * Address the password e-mail comes from, for the member to look for. Read from the settings only,
 * never from how one send went, so that the answer is the same for a member and for a stranger.
 * Null while the site does not send: Firebase's sender is set in its own console, and a wrong
 * address here makes a member search for an e-mail that does not exist.
 */
export function passwordEmailSender(): string | null {
  const from = readSmtpConfig()?.from;
  return from ? (/<([^<>]+)>\s*$/.exec(from)?.[1].trim() ?? from) : null;
}

/**
 * Login page URL used as continue URL of the email: NEXT_PUBLIC_SITE_URL, else the request host
 * (https only, http on localhost). Null when unknown.
 */
export function loginContinueUrl(
  host: string | null,
  forwardedProto: string | null,
  /** Page the member was heading for: they reach it once signed in with the new password. */
  redirectTo?: string | null
): string | null {
  const target = safeRedirectPath(redirectTo);
  const loginPath = loginUrlAfterPassword(target);
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim() || '';
  if (configured) {
    try {
      const url = new URL(loginPath, configured);
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString();
    } catch {
      // Malformed env value: fall back to the request host.
    }
  }
  const cleanHost = host?.split(',')[0]?.trim().toLowerCase();
  if (!cleanHost || !/^[a-z0-9.-]+(:\d+)?$/.test(cleanHost)) return null;
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(cleanHost);
  const proto = isLocal && forwardedProto?.split(',')[0]?.trim() === 'https' ? 'https' : isLocal ? 'http' : 'https';
  return `${proto}://${cleanHost}${loginPath}`;
}
