/**
 * Planned automatic notifications, for the back office list (#515). Client-safe: no server imports.
 *
 * The only planned push today is the weekend poll: the Vercel cron `create-weekend-poll` creates the
 * poll of the coming Saturday every Monday, and an active poll sends the `sondage` push. Keep
 * `WEEKEND_POLL_CRON` in step with `vercel.json` (a test checks it).
 */
export const WEEKEND_POLL_CRON = { path: '/api/cron/create-weekend-poll', schedule: '0 6 * * 1' } as const;

/** Monday, 06:00 UTC: the fields of `WEEKEND_POLL_CRON.schedule`. */
const RUN_DAY = 1;
const RUN_HOUR_UTC = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WeekendPollRun {
  /** When the cron runs (and the push leaves, if a poll is created). */
  runAt: Date;
  /** Saturday of the poll it creates, YYYY-MM-DD. */
  weekendIsoDate: string;
}

/** Next run of the weekend poll cron strictly after `now`, and the Saturday it targets. */
export function nextWeekendPollRun(now: Date = new Date()): WeekendPollRun {
  const daysAhead = (RUN_DAY - now.getUTCDay() + 7) % 7;
  let runAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysAhead, RUN_HOUR_UTC));
  if (runAt.getTime() <= now.getTime()) runAt = new Date(runAt.getTime() + 7 * DAY_MS);
  // The cron's `getUpcomingSaturdayIso` runs on a UTC server: Monday + 5 days.
  const weekendIsoDate = new Date(runAt.getTime() + 5 * DAY_MS).toISOString().slice(0, 10);
  return { runAt, weekendIsoDate };
}
