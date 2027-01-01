import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _clearMockLogs, getActivityLogsSince } from '@/app/lib/logging/activityLogger';
import { _resetTechnicalLog, recordServerError, recordTechnical, TECHNICAL_MAX_PER_HOUR } from '@/app/lib/logging/technical-log';
import * as session from '@/app/lib/auth/session';
import type { ActivityLog } from '@/app/types/logging';

const lines = async (): Promise<ActivityLog[]> => getActivityLogsSince(0);
const request = { path: '/sondage?x=ana@club.be', method: 'GET', headers: { 'user-agent': 'iPhone Mobile', cookie: 'a=b', 'x-forwarded-for': '194.154.20.99' } };
const NOW = 1_800_000_000_000;

beforeEach(() => {
  vi.restoreAllMocks();
  _clearMockLogs();
  _resetTechnicalLog();
});

describe('recordTechnical', () => {
  const line = { action: 'error:page', title: 'T', context: { path: '/a', ip: '1.2.3.4' } };

  it('writes the same line of the same person once per ten minutes', async () => {
    expect(await recordTechnical(line, NOW)).toMatch(/^log_/);
    expect(await recordTechnical(line, NOW + 60_000)).toBeNull();
    expect(await recordTechnical({ ...line, context: { path: '/a', ip: '5.6.7.8' } }, NOW + 60_000)).toMatch(/^log_/);
    expect(await recordTechnical(line, NOW + 11 * 60_000)).toMatch(/^log_/);
    expect((await lines()).every((l) => l.category === 'technical')).toBe(true);
  });

  it('stops at the ceiling of the hour, then starts again', async () => {
    for (let i = 0; i < TECHNICAL_MAX_PER_HOUR; i++) await recordTechnical({ ...line, title: `T${i}` }, NOW);
    expect(await recordTechnical({ ...line, title: 'one more' }, NOW + 1000)).toBeNull();
    expect(await recordTechnical({ ...line, title: 'one more' }, NOW + 61 * 60_000)).toMatch(/^log_/);
  });
});

describe('recordServerError', () => {
  it('says which page failed for whom, and why, without the query', async () => {
    vi.spyOn(session, 'getSessionUserFromRequest').mockResolvedValue({ id: 'm1', name: 'Ana', email: 'ana@club.be', role: ['Member'] } as never);
    await recordServerError(Object.assign(new Error('RTDB down'), { digest: '42' }), request, 'render');
    expect(await lines()).toEqual([
      expect.objectContaining({
        action: 'error:server',
        title: 'Erreur du serveur (page) : /sondage',
        severity: 'error',
        user: expect.objectContaining({ isAuthenticated: true, userId: 'm1', userName: 'Ana' }),
        context: expect.objectContaining({ path: '/sondage', deviceType: 'mobile', ip: '194.154.20.xxx' }),
        metadata: expect.objectContaining({ message: 'Error: RTDB down', digest: '42', method: 'GET' }),
      }),
    ]);
  });

  it('still writes the line when the session cannot be read', async () => {
    vi.spyOn(session, 'getSessionUserFromRequest').mockRejectedValue(new Error('no secret'));
    await recordServerError(new Error('x'), request, 'action');
    expect((await lines())[0]).toMatchObject({ title: 'Erreur du serveur (action) : /sondage', user: { isAuthenticated: false } });
  });

  it('is only a warning for a tab older than the deploy, and nothing for a cancelled request', async () => {
    vi.spyOn(session, 'getSessionUserFromRequest').mockResolvedValue(null);
    await recordServerError(new Error('Failed to find Server Action "x".'), request, 'action');
    await recordServerError(new Error('aborted'), request, 'render');
    expect((await lines()).map((l) => l.severity)).toEqual(['warn']);
  });
});
