/**
 * End-of-event email: asks the admins and the road captains to check the Carré Vert of a ride.
 *
 * When a ride is over, the riders ticked in Pointage Express (many of them pre-checked from the
 * weekend poll, app/lib/poll-attendance) are mailed to the people who run the Carré Vert, who say
 * the list is right or correct it. Pure functions only (no Firebase, no SMTP): the server side is
 * app/lib/event-end-mail-server.ts.
 */
import { SITE_URL } from '../constants/site';
import { ROUTES } from '../constants/routes';
import { checkIsAdmin, getAdminEmails, normalizeRoles, roleRank } from '../constants/roles';
import { formatFrenchDate } from '../utils/date';

/** What `attendance/<eventId>/endMail` holds once the email has been sent. */
export interface EndMailRecord {
  /** When it was sent (ISO). */
  at: string;
  /** Who triggered it: an admin's display name, or "cron". */
  by: string;
  /** Addresses it went to (a count: the addresses are not stored). */
  recipients: number;
}

/** A rider ticked on the ride. */
export interface EventEndRider {
  memberId: string;
  name: string;
  /** Group code ('A', 'BC'...); '' when unknown. */
  group: string;
  /** True when the weekend poll ticked this rider (the captain did not tick them by hand). */
  fromPoll: boolean;
}

/** A member who said in the poll that they ride, but is not ticked. */
export interface EventEndMissing {
  name: string;
  group: string;
}

/** What the email says about one ride. */
export interface EventEndSummary {
  eventId: string;
  isoDate: string;
  location: string;
  departure?: string;
  riders: EventEndRider[];
  /** Poll respondents who are not ticked: the likely misses to check. */
  missing: EventEndMissing[];
}

export interface EventEndMessage {
  subject: string;
  text: string;
  html: string;
}

const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/** Rank `roleRank` gives to « Capitaine de Route ». */
const CAPTAIN_RANK = 5;

/**
 * Addresses that get the email: every admin (Président, Admin / WebMaster, and the ADMIN_EMAILS
 * addresses even when they are not in the roster) and every Capitaine de Route, who runs the
 * Carré Vert pointage (app/constants/roles.ts). Lower-cased, valid, each once, in a stable order.
 */
export function eventEndRecipients(
  members: readonly { role?: string[] | string | null; email?: string | null }[],
  adminEmails: readonly string[] = getAdminEmails()
): string[] {
  const addresses = new Set<string>();
  const add = (email: string | null | undefined): void => {
    const clean = email?.trim().toLowerCase();
    if (clean && EMAIL_PATTERN.test(clean)) addresses.add(clean);
  };

  for (const member of members) {
    const isAdmin = checkIsAdmin({ role: member.role, email: member.email });
    const isCaptain = normalizeRoles(member.role).some((role) => roleRank(role) === CAPTAIN_RANK);
    if (isAdmin || isCaptain) add(member.email);
  }
  adminEmails.forEach(add);
  return [...addresses].sort();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const byName = (a: { name: string }, b: { name: string }): number =>
  a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });

const plural = (count: number, one: string, many: string): string => `${count} ${count > 1 ? many : one}`;

const groupSuffix = (group: string): string => (group ? ` (groupe ${group})` : '');

/** Builds the subject, the plain text and the HTML of the email for one ride. */
export function buildEventEndMessage(summary: EventEndSummary, siteUrl: string = SITE_URL): EventEndMessage {
  const date = formatFrenchDate(summary.isoDate) || summary.isoDate;
  const place = summary.location.trim() || 'Sortie du club';
  const riders = [...summary.riders].sort(byName);
  const missing = [...summary.missing].sort(byName);
  const fromPoll = riders.filter((r) => r.fromPoll).length;
  const pointageUrl = `${siteUrl}${ROUTES.ADMIN.POINTAGE_EXPRESS}`;
  const carreVertUrl = `${siteUrl}${ROUTES.ADMIN.CARRE_VERT}`;

  const subject = `Carré Vert à vérifier : ${place}, ${date.toLowerCase()}`;

  const countLine =
    `${plural(riders.length, 'coureur pointé', 'coureurs pointés')}` +
    (fromPoll > 0 ? `, dont ${fromPoll} pré-coché${fromPoll > 1 ? 's' : ''} depuis le sondage` : '');
  const departureLine = summary.departure?.trim() ? `Départ : ${summary.departure.trim()}` : '';

  const riderLine = (r: EventEndRider): string =>
    `${r.name}${groupSuffix(r.group)}${r.fromPoll ? ' · pré-coché depuis le sondage' : ''}`;
  const missingLine = (m: EventEndMissing): string => `${m.name}${groupSuffix(m.group)}`;

  const ask =
    'Merci de vérifier cette liste. Si elle est juste, il n’y a rien à faire : ' +
    'les coureurs pointés ont déjà leur Carré Vert. Sinon, corrigez le pointage ' +
    '(ajoutez ou retirez des coureurs).';

  const text = [
    `Carré Vert — ${place}`,
    `${date}${departureLine ? ` · ${departureLine}` : ''}`,
    '',
    countLine,
    '',
    riders.length > 0 ? riders.map((r) => `- ${riderLine(r)}`).join('\n') : '(personne n’est pointé)',
    ...(missing.length > 0
      ? [
          '',
          `Ont répondu « présent » au sondage mais ne sont pas pointés (${missing.length}) :`,
          missing.map((m) => `- ${missingLine(m)}`).join('\n'),
        ]
      : []),
    '',
    ask,
    '',
    `Pointage Express : ${pointageUrl}`,
    `Pointage Carré Vert : ${carreVertUrl}`,
    '',
    'Message automatique du site du Club de Blanmont.',
  ].join('\n');

  const li = (value: string, note?: string): string =>
    `<li style="margin:2px 0">${escapeHtml(value)}${note ? ` <span style="color:#5b6b3a">· ${escapeHtml(note)}</span>` : ''}</li>`;

  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1d2125;max-width:560px">',
    `<h2 style="margin:0 0 4px;font-size:18px">Carré Vert — ${escapeHtml(place)}</h2>`,
    `<p style="margin:0 0 12px;color:#4b5563">${escapeHtml(date)}${departureLine ? ` · ${escapeHtml(departureLine)}` : ''}</p>`,
    `<p style="margin:0 0 8px"><strong>${escapeHtml(countLine)}</strong></p>`,
    riders.length > 0
      ? `<ul style="margin:0 0 16px;padding-left:20px">${riders
          .map((r) => li(`${r.name}${groupSuffix(r.group)}`, r.fromPoll ? 'pré-coché depuis le sondage' : undefined))
          .join('')}</ul>`
      : '<p style="margin:0 0 16px"><em>Personne n’est pointé.</em></p>',
    ...(missing.length > 0
      ? [
          `<p style="margin:0 0 8px"><strong>Ont répondu « présent » au sondage mais ne sont pas pointés (${missing.length})</strong></p>`,
          `<ul style="margin:0 0 16px;padding-left:20px">${missing.map((m) => li(missingLine(m))).join('')}</ul>`,
        ]
      : []),
    `<p style="margin:0 0 16px">${escapeHtml(ask)}</p>`,
    `<p style="margin:0 0 4px"><a href="${escapeHtml(pointageUrl)}">Ouvrir Pointage Express</a></p>`,
    `<p style="margin:0 0 16px"><a href="${escapeHtml(carreVertUrl)}">Ouvrir le pointage Carré Vert</a></p>`,
    '<p style="margin:0;color:#6b7280;font-size:12px">Message automatique du site du Club de Blanmont.</p>',
    '</div>',
  ].join('');

  return { subject, text, html };
}
