import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as adminModule from '@/app/lib/firebase/admin';
import { listPushLog, pushLogEntry, recordPushSend } from '@/app/lib/push/log';

function fakeDb(value: unknown) {
  const push = vi.fn().mockResolvedValue(undefined);
  const query = { limitToLast: vi.fn(), once: vi.fn().mockResolvedValue({ val: () => value }) };
  query.limitToLast.mockReturnValue(query);
  const node = { push, orderByKey: vi.fn(() => query) };
  const ref = vi.fn(() => node);
  vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref } as never);
  return { ref, push, query };
}

const message = { title: 'Sortie annulée', body: 'Pluie', url: '/calendrier' };
const result = { recipients: 4, sent: 3, removed: 1, failed: 0 };

beforeEach(() => vi.restoreAllMocks());

describe('push log (#515)', () => {
  it('builds an entry with counts, target and sender', () => {
    const at = new Date('2026-12-07T10:00:00Z');
    expect(pushLogEntry('message', message, result, { target: 'all', sender: { id: 'm1', name: 'Nico' }, at })).toEqual({
      sentAt: '2026-12-07T10:00:00.000Z',
      topic: 'message',
      ...message,
      target: 'all',
      sender: { id: 'm1', name: 'Nico' },
      ...result,
    });
    expect(pushLogEntry('trace', message, result, { target: 'all' })).not.toHaveProperty('sender');
  });

  it('appends an entry under push-log', async () => {
    const db = fakeDb(null);
    const entry = pushLogEntry('trace', message, result, { target: 'all' });
    await recordPushSend(entry);
    expect(db.ref).toHaveBeenCalledWith('push-log');
    expect(db.push).toHaveBeenCalledWith(entry);
  });

  it('lists the latest entries newest first and skips malformed ones', async () => {
    const db = fakeDb({
      a: { sentAt: '2026-12-01T08:00:00.000Z', topic: 'sondage', title: 'Nouveau sondage', body: 'x', url: '/sondage', target: 'all', recipients: 5, sent: 5 },
      b: { sentAt: '2026-12-05T08:00:00.000Z', topic: 'message', title: 'T', body: 'B', target: 'me', sender: { id: 'm1', name: 'Nico' }, recipients: 1, sent: 1, removed: 0, failed: 0 },
      broken: { topic: 'message' },
      unknown: { sentAt: '2026-12-06T08:00:00.000Z', topic: 'spam' },
    });
    const rows = await listPushLog(50);
    expect(db.query.limitToLast).toHaveBeenCalledWith(50);
    expect(rows.map((r) => r.id)).toEqual(['b', 'a']);
    expect(rows[0]).toMatchObject({ target: 'me', sender: { id: 'm1', name: 'Nico' }, url: '/' });
    expect(rows[1]).toMatchObject({ target: 'all', recipients: 5, sent: 5, removed: 0, failed: 0 });
    expect(rows[1]).not.toHaveProperty('sender');
  });

  it('returns an empty list when nothing was sent yet', async () => {
    fakeDb(null);
    expect(await listPushLog()).toEqual([]);
  });
});
