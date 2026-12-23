import type { ActivityLog } from '@/app/types/logging';

/** Half an hour without an event ends a session. */
export const SESSION_GAP_MS = 30 * 60 * 1000;

/** The events of one person cut into sessions, each in chronological order. */
export function splitSessions(logs: readonly ActivityLog[]): ActivityLog[][] {
  const sessions: ActivityLog[][] = [];
  let last = -Infinity;
  for (const log of [...logs].sort((a, b) => a.timestampMs - b.timestampMs)) {
    if (log.timestampMs - last > SESSION_GAP_MS) sessions.push([]);
    sessions[sessions.length - 1].push(log);
    last = log.timestampMs;
  }
  return sessions;
}

/** « 45 s », « 12 min 05 s », « 1 h 20 min ». */
export function elapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  const two = (n: number): string => String(n).padStart(2, '0');
  if (total < 60) return `${total} s`;
  if (total < 3600) return `${Math.floor(total / 60)} min ${two(total % 60)} s`;
  return `${Math.floor(total / 3600)} h ${two(Math.floor((total % 3600) / 60))} min`;
}
