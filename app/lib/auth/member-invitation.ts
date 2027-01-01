/**
 * « Inviter à se connecter »: the ready-written e-mail that tells a new member their access is open.
 *
 * Creating a member record sends nothing by itself. The officer sends this one from their own
 * mailbox (a `mailto:` link), so it needs no mail server and the member can simply reply.
 * The link opens the « 1re connexion » tab and brings the member to the weekend poll afterwards.
 */

import { SITE_URL } from '@/app/constants/site';

const INVITATION_PATH = '/login?mode=activate&redirect=%2Fsondage';

export const INVITE_LABEL = 'Inviter à se connecter';

export function memberInvitationText(firstName: string, email: string): string {
  const greeting = firstName.trim() ? `Bonjour ${firstName.trim()},` : 'Bonjour,';
  return [
    greeting,
    '',
    'Votre accès au site du club est prêt. Pour l’ouvrir :',
    '',
    `1. Ouvrez ${SITE_URL}${INVITATION_PATH}`,
    `2. Tapez votre adresse ${email}, puis touchez « Recevoir le lien ».`,
    '3. Un e-mail arrive en une minute ou deux. Cherchez aussi dans les indésirables. Son lien vous fait choisir votre mot de passe.',
    '4. Connectez-vous : le sondage du week-end vous attend.',
    '',
    'Un souci ? Répondez à cet e-mail.',
    '',
    'Sportivement,',
    'Le comité du CC Saint-Martin Blanmont',
  ].join('\n');
}

/** `mailto:` link with the invitation written, or null for a member without an address (no sign-in possible). */
export function memberInvitationHref(member: { firstName?: string | null; email?: string | null }): string | null {
  const email = (member.email ?? '').trim().toLowerCase();
  if (!email) return null;
  const subject = encodeURIComponent('Votre accès au site du CC Saint-Martin Blanmont');
  // RFC 6068: line breaks are CRLF, and the address is encoded except for its @.
  const body = encodeURIComponent(memberInvitationText(member.firstName ?? '', email).replace(/\n/g, '\r\n'));
  return `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${subject}&body=${body}`;
}
