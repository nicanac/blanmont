/**
 * Outgoing email over SMTP (nodemailer). Server only.
 *
 * The club has no mail provider of its own: the app talks to whatever SMTP server the env vars
 * name (a relay on the club's VPS, a mailbox, a transactional service). Mail stays off, and a
 * caller gets `{ sent: false, reason: 'not-configured' }`, until SMTP_HOST and MAIL_FROM are set.
 *
 * Env (docs/database.md §2): SMTP_HOST, SMTP_PORT (default 587), SMTP_SECURE ("true" = TLS from the
 * first byte, normally port 465; otherwise STARTTLS is used when the server offers it), SMTP_USER and
 * SMTP_PASS (both or neither), MAIL_FROM ("Club <no-reply@example.org>"), MAIL_REPLY_TO (optional).
 */
import nodemailer from 'nodemailer';
import { assertNotSimulating } from '@/app/lib/auth/simulation-guard';
import { isPractising } from '@/app/lib/practice-club/mode';

export interface MailMessage {
  /** One or several addresses; each one gets its own copy hidden from the others. */
  to: string[];
  subject: string;
  text: string;
  html: string;
  /**
   * The message is for its one recipient only (a password link): it is addressed to them and no copy
   * goes anywhere else. Otherwise the visible "To" is the club's reply address, which gets a copy.
   */
  personal?: boolean;
}

export type MailResult =
  | { sent: true; recipients: number }
  | { sent: false; reason: 'not-configured' | 'no-recipient' | 'failed'; error?: string };

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  auth?: { user: string; pass: string };
  from: string;
  replyTo?: string;
}

/** The SMTP settings from the environment, or null while mail is not configured. */
export function readSmtpConfig(env: NodeJS.ProcessEnv = process.env): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim();
  const from = env.MAIL_FROM?.trim();
  if (!host || !from) return null;

  const port = Number.parseInt(env.SMTP_PORT ?? '', 10);
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  return {
    host,
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 587,
    secure: env.SMTP_SECURE?.trim().toLowerCase() === 'true',
    ...(user && pass ? { auth: { user, pass } } : {}),
    from,
    ...(env.MAIL_REPLY_TO?.trim() ? { replyTo: env.MAIL_REPLY_TO.trim() } : {}),
  };
}

export function mailConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return isPractising() || readSmtpConfig(env) !== null;
}

/**
 * Sends one message. Never throws: a failure comes back as `{ sent: false, reason: 'failed' }`
 * with the transport's message (it never contains the SMTP password).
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

  try {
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
    await transport.sendMail({
      from: config.from,
      ...(message.personal ? { to } : { to: config.replyTo ?? config.from, bcc: to }),
      ...(config.replyTo ? { replyTo: config.replyTo } : {}),
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return { sent: true, recipients: to.length };
  } catch (error) {
    return { sent: false, reason: 'failed', error: error instanceof Error ? error.message : String(error) };
  }
}
