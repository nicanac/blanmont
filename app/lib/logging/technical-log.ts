/**
 * Errors in the journal (category « Technique »), from the browser (/api/logs) or from the server itself
 * (instrumentation.ts). One cause can fail at each request: the same line of the same person is written once per
 * ten minutes, and the whole category stops at a ceiling per hour, so a bad day never fills the database.
 */
import { NextRequest } from 'next/server';
import { recordActivity, type RecordActivityInput } from './activityLogger';
import { describeError, isIgnoredError } from './error-text';
import { extractClientIp } from './ipAnonymizer';
import { parseDeviceType } from './visitorSession';

const SAME_LINE_MS = 10 * 60_000;
const HOUR_MS = 60 * 60_000;
export const TECHNICAL_MAX_PER_HOUR = 200;

// One process serves the site, and a restart only forgets what was already written.
const written = new Map<string, number>();

function mayWrite(key: string, now: number): boolean {
  for (const [k, at] of written) if (now - at > HOUR_MS) written.delete(k);
  const last = written.get(key);
  if (last !== undefined && now - last < SAME_LINE_MS) return false;
  if (written.size >= TECHNICAL_MAX_PER_HOUR) return false;
  written.delete(key);
  written.set(key, now);
  return true;
}

/** Writes the line, or returns null when it was just written or the hour is full. */
export async function recordTechnical(input: Omit<RecordActivityInput, 'category'>, now = Date.now()): Promise<string | null> {
  const who = input.user?.userId ?? input.context?.ip ?? '';
  if (!mayWrite([input.action, input.title, input.context?.path ?? '', who].join('|'), now)) return null;
  return recordActivity({ ...input, category: 'technical' });
}

interface ErrorRequest {
  path: string;
  method: string;
  headers: Record<string, string | string[] | undefined>;
}

const WHERE: Record<string, string> = { render: 'page', route: 'adresse', action: 'action', proxy: 'proxy' };

/** An error the server did not handle. The browser only gets a code for it (`digest`): the reason is here. */
export async function recordServerError(error: unknown, request: ErrorRequest, routeType: string): Promise<void> {
  try {
    const details = describeError(error);
    if (isIgnoredError(error instanceof Error ? error.message : String(error ?? ''))) return;
    const path = request.path.split('?')[0];
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
    // Who met it. Never a reason to lose the line: the session itself may be what failed.
    const { getSessionUserFromRequest } = await import('@/app/lib/auth/session');
    const session = await getSessionUserFromRequest(new NextRequest(new URL(path, 'http://site'), { headers })).catch(() => null);
    const userAgent = headers.get('user-agent') ?? undefined;
    const digest = error instanceof Error && 'digest' in error ? String(error.digest) : undefined;
    // A tab opened before a deploy, or a robot: the site already offers the member to reload.
    const stale = /Failed to find Server Action/.test(details.message);
    await recordTechnical({
      action: 'error:server',
      title: `Erreur du serveur (${WHERE[routeType] ?? routeType}) : ${path}`.slice(0, 200),
      severity: stale ? 'warn' : 'error',
      user: session
        ? { isAuthenticated: true, userId: session.id, userName: session.name, userEmail: session.email, role: session.role }
        : { isAuthenticated: false },
      context: { path, userAgent, deviceType: parseDeviceType(userAgent), ip: extractClientIp(headers) },
      metadata: { ...details, method: request.method, ...(digest ? { digest } : {}) },
    });
  } catch (failure) {
    console.error('[technical-log] error not recorded:', failure);
  }
}

/** Tests only: forgets what was already written. */
export const _resetTechnicalLog = (): void => written.clear();
