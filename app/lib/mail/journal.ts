/**
 * One line of the activity journal per e-mail of the site, and what the dashboard reads back from
 * them: the e-mails that never left, and how much of the day's limit is used. Server only.
 */
import { recordActivity } from '@/app/lib/logging/activityLogger';
import type { ActivityLog, LogSeverity } from '@/app/types/logging';

export type MailKind = 'password' | 'ride-end';
/** `sent_by_firebase`: both services failed and Firebase sent its own password e-mail. */
export type MailOutcome = 'sent' | 'sent_by_backup' | 'sent_by_firebase' | 'failed';

export const MAIL_KIND_LABELS: Record<MailKind, string> = {
  password: 'choix du mot de passe',
  'ride-end': 'Carré Vert à vérifier',
};

const OUTCOMES: Record<MailOutcome, { title: string; severity: LogSeverity }> = {
  sent: { title: 'E-mail parti', severity: 'info' },
  sent_by_backup: { title: 'E-mail parti par le service de secours', severity: 'warn' },
  sent_by_firebase: { title: 'E-mail parti par Firebase', severity: 'warn' },
  failed: { title: 'E-mail non parti', severity: 'error' },
};

export interface MailRecord {
  kind: MailKind;
  ref: string;
  outcome: MailOutcome;
  /** Addresses a service accepted. */
  recipients: number;
  /** Addresses none accepted. */
  missed?: readonly string[];
  /** Messages the first service counts against its daily limit. */
  counted?: number;
  /** Why the first service, or both, did not send it. */
  error?: string;
}

/** Writes the line. Never throws: the e-mail matters more than its trace. */
export async function recordMail(mail: MailRecord): Promise<void> {
  const { title, severity } = OUTCOMES[mail.outcome];
  const missed = mail.missed ?? [];
  try {
    await recordActivity({
      category: 'admin',
      action: `mail:${mail.outcome}`,
      title: `${title} : ${MAIL_KIND_LABELS[mail.kind]}`,
      severity: mail.outcome === 'sent' && missed.length > 0 ? 'warn' : severity,
      // A personal message is about its one recipient; the others are about a ride.
      user: { isAuthenticated: false, userName: 'Envoi des e-mails', userEmail: mail.kind === 'password' ? mail.ref : null },
      metadata: {
        kind: mail.kind,
        ref: mail.ref,
        recipients: mail.recipients,
        counted: mail.counted ?? 0,
        ...(missed.length > 0 ? { missed } : {}),
        ...(mail.error ? { error: mail.error.slice(0, 500) } : {}),
      },
    });
  } catch (error) {
    console.error('[mail] journal line not written:', error);
  }
}

/** How far back the dashboard looks for e-mails that never left. */
export const MAIL_HEALTH_DAYS = 14;
/** What the free plans of the usual services allow in a day; MAIL_DAILY_LIMIT says otherwise. */
const DEFAULT_DAILY_LIMIT = 100;
/** From this share of the limit on, the dashboard shows the day's count. */
const NEAR_LIMIT = 0.7;

export interface LostMail {
  kind: MailKind;
  ref: string;
  /** Last try, ISO 8601. */
  at: string;
  /** Addresses that did not get it; empty when nobody did. */
  missed: string[];
}

export interface MailHealth {
  lost: LostMail[];
  /** E-mails another service had to send, over the period. */
  rescued: number;
  /** Messages of the day against the limit of the first service (a day in UTC, as services count). */
  today: number;
  limit: number;
  nearLimit: boolean;
}

export function mailDailyLimit(env: NodeJS.ProcessEnv = process.env): number {
  const limit = Number.parseInt(env.MAIL_DAILY_LIMIT ?? '', 10);
  return limit > 0 ? limit : DEFAULT_DAILY_LIMIT;
}

const PASSWORD_SETTLED = new Set(['auth:login_success', 'auth:activation_requested']);

const isKind = (value: unknown): value is MailKind => typeof value === 'string' && Object.hasOwn(MAIL_KIND_LABELS, value);
const normalize = (value: unknown): string => (typeof value === 'string' ? value.trim().toLowerCase() : '');

/**
 * The state of the e-mails from the journal. A failure is settled by a later send of the same message,
 * and a password e-mail also by the member signing in.
 */
export function readMailHealth(
  logs: ReadonlyArray<ActivityLog>,
  nowMs: number = Date.now(),
  limit: number = mailDailyLimit()
): MailHealth {
  const lost = new Map<string, LostMail>();
  const dayStart = new Date(nowMs).setUTCHours(0, 0, 0, 0);
  let rescued = 0;
  let today = 0;

  for (const log of [...logs].sort((a, b) => a.timestampMs - b.timestampMs)) {
    // A password e-mail has its own lines too: it left whoever sent it, or nobody could send it.
    const member = normalize(log.user.userEmail);
    if (member && PASSWORD_SETTLED.has(log.action)) {
      lost.delete(`password:${member}`);
      continue;
    }
    if (member && log.action === 'auth:activation_email_failed') {
      lost.set(`password:${member}`, { kind: 'password', ref: member, at: log.timestamp, missed: [] });
      continue;
    }
    const { kind, ref, counted, missed } = log.metadata ?? {};
    if (!log.action.startsWith('mail:') || !isKind(kind) || typeof ref !== 'string') continue;

    if (log.timestampMs >= dayStart && typeof counted === 'number') today += counted;
    if (log.action === 'mail:sent_by_backup' || log.action === 'mail:sent_by_firebase') rescued += 1;

    const key = `${kind}:${normalize(ref)}`;
    const left = Array.isArray(missed) ? missed.filter((a): a is string => typeof a === 'string') : [];
    const failed = log.action === 'mail:failed';
    if (failed || left.length > 0) lost.set(key, { kind, ref, at: log.timestamp, missed: failed ? [] : left });
    else lost.delete(key);
  }

  return {
    lost: [...lost.values()].reverse(),
    rescued,
    today,
    limit,
    nearLimit: today >= limit * NEAR_LIMIT,
  };
}
