/**
 * The "choose your password" email sent by the site itself, over its own SMTP (app/lib/mail/send.ts).
 *
 * Why not only Firebase's email: its link opens Firebase's own page, and Google refuses a custom
 * action URL for this project (EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED, API and console). Here Firebase
 * only makes the one-time code; the link opens /auth/action on the site. Server only.
 */
import { SITE_URL } from '@/app/constants/site';
import { getAdminAuth } from '@/app/lib/firebase/admin';
import { escapeHtml } from '@/app/lib/mail/escape-html';
import { sendMail } from '@/app/lib/mail/send';

/** Firebase limits its own emails per address; the public form needs the same brake on ours. */
const COOLDOWN_MS = 60_000;
const WINDOW_MS = 60 * 60_000;
const MAX_PER_WINDOW = 5;

/** Send times per address. In memory: the site runs as one container, and a restart only forgets a brake. */
const sends = new Map<string, number[]>();

/** Tests only: forgets every earlier send. */
export function resetPasswordEmailLimit(): void {
  sends.clear();
}

/** Books a send for `email` at `now`; false when one left less than a minute ago, or five within the hour. */
function bookSend(email: string, now: number): boolean {
  for (const [address, times] of sends) {
    const recent = times.filter((t) => now - t < WINDOW_MS);
    if (recent.length > 0) sends.set(address, recent);
    else sends.delete(address);
  }
  const times = sends.get(email) ?? [];
  if (times.length >= MAX_PER_WINDOW || times.some((t) => now - t < COOLDOWN_MS)) return false;
  sends.set(email, [...times, now]);
  return true;
}

function releaseSend(email: string, at: number): void {
  const times = [...(sends.get(email) ?? [])];
  const index = times.indexOf(at);
  if (index >= 0) times.splice(index, 1);
  if (times.length > 0) sends.set(email, times);
  else sends.delete(email);
}

/**
 * Link to /auth/action carrying the one-time code of a Firebase link.
 *
 * The host is always SITE_URL, never the one of the request: a forged Host header would otherwise
 * send a member's code to somebody else's site. `continueUrl` is kept only when it is on the site.
 */
export function sitePasswordLink(firebaseLink: string, continueUrl: string | null): string {
  const oobCode = new URL(firebaseLink).searchParams.get('oobCode');
  if (!oobCode) throw new Error('Firebase link without a code');
  const link = new URL('/auth/action', SITE_URL);
  link.searchParams.set('mode', 'resetPassword');
  link.searchParams.set('oobCode', oobCode);
  if (continueUrl && new URL(continueUrl).origin === link.origin) link.searchParams.set('continueUrl', continueUrl);
  return link.toString();
}

/** Subject, plain text and HTML of the email. */
export function buildPasswordMessage(link: string): { subject: string; text: string; html: string } {
  const intro = 'Voici le lien pour choisir votre mot de passe sur le site du Club de Blanmont.';
  const limits = 'Ce lien ne sert qu’une fois et expire rapidement. S’il ne marche plus, demandez-en un autre depuis la page de connexion.';
  const ignore = 'Vous n’avez rien demandé ? Ignorez cet e-mail : votre mot de passe ne change pas.';
  const footer = 'Message automatique du site du Club de Blanmont.';

  return {
    subject: 'Choisissez votre mot de passe – Club de Blanmont',
    text: ['Bonjour,', '', intro, '', link, '', limits, '', ignore, '', footer].join('\n'),
    html: [
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1d2125;max-width:560px">',
      '<p style="margin:0 0 12px">Bonjour,</p>',
      `<p style="margin:0 0 16px">${escapeHtml(intro)}</p>`,
      `<p style="margin:0 0 16px"><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;border-radius:4px;background:#d63535;color:#ffffff;font-weight:bold;text-decoration:none">Choisir mon mot de passe</a></p>`,
      `<p style="margin:0 0 4px;color:#4b5563;font-size:13px">Le bouton ne s’ouvre pas ? Copiez cette adresse dans votre navigateur :</p>`,
      `<p style="margin:0 0 16px;font-size:13px;word-break:break-all">${escapeHtml(link)}</p>`,
      `<p style="margin:0 0 8px">${escapeHtml(limits)}</p>`,
      `<p style="margin:0 0 16px">${escapeHtml(ignore)}</p>`,
      `<p style="margin:0;color:#6b7280;font-size:12px">${escapeHtml(footer)}</p>`,
      '</div>',
    ].join(''),
  };
}

/**
 * Emails the link to `email` (the account must exist).
 * 'failed' means nothing went out: the caller can still ask Firebase to send its own email.
 */
export async function sendSitePasswordEmail(
  email: string,
  continueUrl: string | null
): Promise<'sent' | 'rate_limited' | 'failed'> {
  const now = Date.now();
  if (!bookSend(email, now)) return 'rate_limited';
  try {
    const firebaseLink = await getAdminAuth().generatePasswordResetLink(email);
    const result = await sendMail({
      to: [email],
      personal: true,
      ...buildPasswordMessage(sitePasswordLink(firebaseLink, continueUrl)),
    });
    if (result.sent) return 'sent';
    console.error(`[password-email] site email not sent (${result.reason}): ${result.error ?? ''}`);
  } catch (error) {
    // The code only, or the name: a message could quote the link.
    const code = (error as { code?: unknown } | null)?.code;
    console.error(`[password-email] site email not sent: ${typeof code === 'string' ? code : error instanceof Error ? error.name : 'unknown'}`);
  }
  releaseSend(email, now);
  return 'failed';
}
