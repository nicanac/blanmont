/**
 * What went wrong on the member's screen, sent to the journal (/admin/logs, category « Technique »). Browser only.
 * Works without the audience consent: no visitor identifier is read, made or sent, only the error and its page
 * (/confidentialite says so). A report that cannot leave, the usual case when the connection just dropped, waits in
 * the tab and leaves with the next page.
 */
import { isPractising } from '@/app/lib/brevet/gate';
import type { ActivityClientLogInput } from '@/app/lib/validation/logging';
import { cleanErrorText, describeError, isIgnoredError } from './error-text';

const QUEUE_KEY = 'ccb_error_reports';
const QUEUE_MAX = 10;
/** A page that fails in a loop says so a few times, not hundreds. */
const MAX_PER_PAGE = 15;

const sent = new Set<string>();

function readQueue(): ActivityClientLogInput[] {
  try {
    const queue: unknown = JSON.parse(sessionStorage.getItem(QUEUE_KEY) ?? '[]');
    return Array.isArray(queue) ? queue : [];
  } catch {
    return [];
  }
}

function keep(report: ActivityClientLogInput): void {
  try {
    const metadata = { occurredAt: new Date().toISOString(), ...report.metadata };
    sessionStorage.setItem(QUEUE_KEY, JSON.stringify([...readQueue(), { ...report, metadata }].slice(-QUEUE_MAX)));
  } catch {
    // Storage refused (private window): this report is lost, the page is not.
  }
}

async function post(report: ActivityClientLogInput): Promise<void> {
  try {
    await fetch('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
      keepalive: true,
    });
  } catch {
    keep(report);
  }
}

/** Sends the reports that waited for a connection. */
export function flushErrorReports(): void {
  if (isPractising()) return;
  const queue = readQueue();
  if (queue.length === 0) return;
  try {
    sessionStorage.removeItem(QUEUE_KEY);
  } catch {
    return;
  }
  for (const report of queue) void post(report);
}

function report(action: string, title: string, severity: 'warn' | 'error', metadata: Record<string, unknown>): void {
  if (typeof window === 'undefined' || isPractising()) return; // « Le Brevet »: nothing of a practice reaches the club
  const path = window.location.pathname;
  const key = `${action}|${path}|${title}|${String(metadata.message ?? '')}`;
  if (sent.has(key) || sent.size >= MAX_PER_PAGE) return;
  sent.add(key);
  void post({
    category: 'technical',
    action,
    title: title.slice(0, 200),
    severity,
    path,
    metadata: { ...metadata, version: process.env.NEXT_PUBLIC_APP_VERSION },
  });
}

/** An error page is on screen. `digest` links it to the line the server wrote about the same error. */
export function reportErrorPage(error: unknown): void {
  const digest = error instanceof Error && 'digest' in error ? error.digest : undefined;
  report('error:page', `Page d’erreur affichée : ${window.location.pathname}`, 'error', {
    ...describeError(error),
    ...(digest ? { digest: String(digest) } : {}),
  });
}

/** An error nothing caught: the member may have seen a button that does nothing. */
export function reportBrowserError(error: unknown): void {
  const stack = error instanceof Error ? error.stack : undefined;
  if (isIgnoredError(error instanceof Error ? error.message : String(error ?? ''), stack)) return;
  const details = describeError(error);
  report('error:browser', `Erreur du navigateur : ${details.message}`, 'warn', details);
}

/** The site told the member that what they asked did not work. `message` is what they read. */
export function reportRefusal(message: string): void {
  const text = cleanErrorText(message);
  if (text) report('error:refusal', `Message d’erreur affiché : ${text}`, 'warn', { message: text });
}

/** Tests only: forgets what was already sent. */
export const _resetErrorReports = (): void => sent.clear();
