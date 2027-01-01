/**
 * Outgoing email over SMTP (nodemailer). Server only.
 *
 * The club has no mail provider of its own: the app talks to whatever SMTP server the env vars
 * name (a relay on the club's VPS, a mailbox, a transactional service). Mail stays off, and a
 * caller gets `{ sent: false, reason: 'not-configured' }`, until SMTP_HOST and MAIL_FROM are set.
 *
 * A second service can take over: with SMTP_BACKUP_HOST set, a message the first one refuses (its daily
 * limit, a wrong key) or does not answer leaves through it, and so do the single addresses it turned
 * down. Every send ends as one line of the activity journal (./journal).
 *
 * Env (docs/database.md §2, docs/emails.md): SMTP_HOST, SMTP_PORT (default 587), SMTP_SECURE ("true" = TLS from the
 * first byte, normally port 465; otherwise STARTTLS is used when the server offers it), SMTP_USER and
 * SMTP_PASS (both or neither), MAIL_FROM ("Club <no-reply@example.org>"), MAIL_REPLY_TO (optional), and
 * the same five under SMTP_BACKUP_*. The sender is the same on both: its domain must be set up twice.
 */
import nodemailer from 'nodemailer';
import { assertNotSimulating } from '@/app/lib/auth/simulation-guard';
import { isPractising } from '@/app/lib/practice-club/mode';
import { recordMail, type MailKind } from './journal';

export interface MailMessage {
  /** One or several addresses; each one gets its own copy hidden from the others. */
  to: string[];
  subject: string;
  text: string;
  html: string;
  /** What it is, for the journal. */
  kind: MailKind;
  /** What it is about (a ride's id; a personal message: its recipient): a later send of the same settles a failure. */
  ref: string;
  /**
   * The message is for its one recipient only (a password link): it is addressed to them and no copy
   * goes anywhere else. Otherwise the visible "To" is the club's reply address, which gets a copy.
   */
  personal?: boolean;
}

export type MailResult =
  | {
      sent: true;
      recipients: number;
      /** The first service failed and the second one sent it, all or part. */
      backup?: true;
      /** Addresses no service accepted, when the others were. */
      missed?: string[];
    }
  | { sent: false; reason: 'not-configured' | 'no-recipient' | 'failed'; error?: string };

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  auth?: { user: string; pass: string };
  from: string;
  replyTo?: string;
}

/** The settings of one service, `SMTP_*` or `SMTP_BACKUP_*`; null while its host or the sender is missing. */
function readService(prefix: 'SMTP' | 'SMTP_BACKUP', env: NodeJS.ProcessEnv): SmtpConfig | null {
  const host = env[`${prefix}_HOST`]?.trim();
  const from = env.MAIL_FROM?.trim();
  if (!host || !from) return null;

  const port = Number.parseInt(env[`${prefix}_PORT`] ?? '', 10);
  const user = env[`${prefix}_USER`]?.trim();
  const pass = env[`${prefix}_PASS`];
  return {
    host,
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 587,
    secure: env[`${prefix}_SECURE`]?.trim().toLowerCase() === 'true',
    ...(user && pass ? { auth: { user, pass } } : {}),
    from,
    ...(env.MAIL_REPLY_TO?.trim() ? { replyTo: env.MAIL_REPLY_TO.trim() } : {}),
  };
}

/** The SMTP settings from the environment, or null while mail is not configured. */
export function readSmtpConfig(env: NodeJS.ProcessEnv = process.env): SmtpConfig | null {
  return readService('SMTP', env);
}

/** The second service, or null. It only ever backs up the first: alone, it does not turn mail on. */
export function readBackupSmtpConfig(env: NodeJS.ProcessEnv = process.env): SmtpConfig | null {
  return readSmtpConfig(env) && readService('SMTP_BACKUP', env);
}

export function mailConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return isPractising() || readSmtpConfig(env) !== null;
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Hands the message to one service. Returns the addresses of `to` it turned down; throws when it took none. */
async function deliver(config: SmtpConfig, message: MailMessage, to: string[]): Promise<string[]> {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    ...(config.auth ? { auth: config.auth } : {}),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  // Unless it is personal, one message with every recipient in Bcc: members' addresses are not shown to each other.
  // "To" needs an address that exists: a no-reply sender has no mailbox and bounces every time.
  const info = (await transport.sendMail({
    from: config.from,
    ...(message.personal ? { to } : { to: config.replyTo ?? config.from, bcc: to }),
    ...(config.replyTo ? { replyTo: config.replyTo } : {}),
    subject: message.subject,
    text: message.text,
    html: message.html,
  })) as { rejected?: (string | { address: string })[] } | undefined;
  const rejected = new Set((info?.rejected ?? []).map((r) => (typeof r === 'string' ? r : r.address).toLowerCase()));
  const missed = to.filter((address) => rejected.has(address.toLowerCase()));
  // The visible "To" is not one of ours: a service that took only that one delivered to nobody.
  if (missed.length === to.length) throw new Error('Every recipient was refused');
  return missed;
}

/**
 * Sends one message, through the second service when the first one fails. Never throws: a failure
 * comes back as `{ sent: false, reason: 'failed' }` with the transport's message (it never contains
 * the SMTP password). A service that took the message and then lost the line may have sent it: the
 * second one sends it again, because a message received twice is better than one never received.
 */
export async function sendMail(message: MailMessage): Promise<MailResult> {
  // The invented club has invented addresses: the message counts as sent, and stays here.
  if (isPractising()) return { sent: true, recipients: new Set(message.to).size };
  await assertNotSimulating(); // « Voir en tant que… »: nothing leaves the site while simulating
  const config = readSmtpConfig();
  if (!config) return { sent: false, reason: 'not-configured' };

  const to = [...new Set(message.to.map((address) => address.trim()).filter(Boolean))];
  if (to.length === 0) return { sent: false, reason: 'no-recipient' };
  if (message.personal && to.length > 1) {
    return { sent: false, reason: 'failed', error: 'A personal message has one recipient' };
  }

  const errors: string[] = [];
  let left = to;
  /** Messages the first service counts against its limit: one per address, plus the copy to the club. */
  let counted = 0;
  let backup = false;

  const services = [config, readBackupSmtpConfig()].filter((service) => service !== null);
  for (const [index, service] of services.entries()) {
    if (left.length === 0) break;
    try {
      const missed = await deliver(service, message, left);
      if (index === 0) counted = left.length - missed.length + (message.personal ? 0 : 1);
      else backup = true;
      if (missed.length > 0) errors.push(`${service.host}: ${missed.length} address(es) refused`);
      left = missed;
    } catch (error) {
      errors.push(services.length > 1 ? `${service.host}: ${errorText(error)}` : errorText(error));
    }
  }

  const sent = left.length < to.length;
  const error = errors.join(' | ');
  await recordMail({
    kind: message.kind,
    ref: message.ref,
    outcome: !sent ? 'failed' : backup ? 'sent_by_backup' : 'sent',
    recipients: to.length - left.length,
    missed: left,
    counted,
    error,
  });
  if (!sent) return { sent: false, reason: 'failed', error };
  return {
    sent: true,
    recipients: to.length - left.length,
    ...(backup ? { backup: true } : {}),
    ...(left.length > 0 ? { missed: left } : {}),
  };
}
