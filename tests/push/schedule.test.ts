import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WEEKEND_POLL_CRON, nextWeekendPollRun } from '@/app/lib/push/schedule';

describe('nextWeekendPollRun (#515)', () => {
  it('stays in step with the cron declared in vercel.json', () => {
    const vercel = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8')) as { crons: { path: string; schedule: string }[] };
    expect(vercel.crons).toContainEqual(WEEKEND_POLL_CRON);
  });

  it('picks the coming Monday 06:00 UTC and the Saturday after it', () => {
    // Wednesday 2026-12-09
    expect(nextWeekendPollRun(new Date('2026-12-09T15:00:00Z'))).toEqual({
      runAt: new Date('2026-12-14T06:00:00Z'),
      weekendIsoDate: '2026-12-19',
    });
  });

  it('uses today when it is Monday before the run, next week once it has run', () => {
    expect(nextWeekendPollRun(new Date('2026-12-07T05:59:00Z')).runAt).toEqual(new Date('2026-12-07T06:00:00Z'));
    expect(nextWeekendPollRun(new Date('2026-12-07T06:00:00Z')).runAt).toEqual(new Date('2026-12-14T06:00:00Z'));
  });

  it('crosses month and year ends', () => {
    expect(nextWeekendPollRun(new Date('2026-12-29T10:00:00Z'))).toEqual({
      runAt: new Date('2027-01-04T06:00:00Z'),
      weekendIsoDate: '2027-01-09',
    });
  });
});
