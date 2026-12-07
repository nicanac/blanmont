import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  sendNotification: vi.fn(),
  setVapidDetails: vi.fn(),
  listSubscriptions: vi.fn(),
  removeSubscription: vi.fn(),
  recordPushSend: vi.fn(),
}));
vi.mock('web-push', () => ({ sendNotification: m.sendNotification, setVapidDetails: m.setVapidDetails }));
vi.mock('next/server', () => ({ after: vi.fn(() => { throw new Error('outside a request scope'); }) }));
vi.mock('@/app/lib/push/store', () => ({ listSubscriptions: m.listSubscriptions, removeSubscription: m.removeSubscription }));
vi.mock('@/app/lib/push/log', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/push/log')>()),
  recordPushSend: m.recordPushSend,
}));
const { sendNotification, setVapidDetails, listSubscriptions, removeSubscription, recordPushSend } = m;

import { notifyInBackground, sendPush } from '@/app/lib/push/send';

const sub = (id: string, topics: string[], memberId = 'm1') => ({
  memberId,
  id,
  endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
  keys: { p256dh: 'p', auth: 'a' },
  topics,
});
const message = { title: 'T', body: 'B', url: '/sondage' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'pub');
  vi.stubEnv('VAPID_PRIVATE_KEY', 'priv');
  sendNotification.mockResolvedValue({ statusCode: 201 });
  removeSubscription.mockResolvedValue(undefined);
  recordPushSend.mockResolvedValue(undefined);
});

describe('sendPush', () => {
  it('does nothing without VAPID keys', async () => {
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    expect(await sendPush('sondage', message)).toMatchObject({ skipped: 'not-configured', sent: 0 });
    expect(listSubscriptions).not.toHaveBeenCalled();
    expect(recordPushSend).not.toHaveBeenCalled();
  });

  it('sends only to devices subscribed to the topic, with the topic as tag', async () => {
    listSubscriptions.mockResolvedValue([sub('a', ['sondage']), sub('b', ['trace']), sub('c', ['sondage', 'trace'])]);
    const result = await sendPush('sondage', message);
    expect(result).toEqual({ recipients: 2, sent: 2, removed: 0, failed: 0 });
    expect(sendNotification).toHaveBeenCalledTimes(2);
    expect(JSON.parse(sendNotification.mock.calls[0][1])).toEqual({ ...message, tag: 'sondage' });
    expect(setVapidDetails).toHaveBeenCalledWith('https://blanmont.vercel.app', 'pub', 'priv');
  });

  it('deletes a subscription the push service no longer knows (404 / 410) and counts other errors', async () => {
    listSubscriptions.mockResolvedValue([sub('gone', ['trace']), sub('missing', ['trace']), sub('down', ['trace']), sub('ok', ['trace'])]);
    sendNotification.mockImplementation(async (target: { endpoint: string }) => {
      if (target.endpoint.endsWith('gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
      if (target.endpoint.endsWith('missing')) throw Object.assign(new Error('nf'), { statusCode: 404 });
      if (target.endpoint.endsWith('down')) throw Object.assign(new Error('boom'), { statusCode: 500 });
      return { statusCode: 201 };
    });
    const result = await sendPush('trace', message);
    expect(result).toEqual({ recipients: 4, sent: 1, removed: 2, failed: 1 });
    expect(removeSubscription).toHaveBeenCalledTimes(2);
    expect(removeSubscription).toHaveBeenCalledWith('m1', 'https://fcm.googleapis.com/fcm/send/gone');
  });

  it('sends a test to one member whatever the topics of their devices', async () => {
    listSubscriptions.mockResolvedValue([sub('a', ['trace'], 'me')]);
    const result = await sendPush('message', message, 'me');
    expect(listSubscriptions).toHaveBeenCalledWith('me');
    expect(result.sent).toBe(1);
  });

  it('logs every attempted send with its counts, target and sender (#515)', async () => {
    listSubscriptions.mockResolvedValue([sub('a', ['message'])]);
    await sendPush('message', message);
    expect(recordPushSend).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: 'message', title: 'T', body: 'B', url: '/sondage', target: 'all', recipients: 1, sent: 1, sentAt: expect.any(String) }),
    );
    expect(recordPushSend.mock.lastCall?.[0]).not.toHaveProperty('sender');

    await sendPush('message', message, 'me', { id: 'me', name: 'Nico' });
    expect(recordPushSend).toHaveBeenLastCalledWith(expect.objectContaining({ target: 'me', sender: { id: 'me', name: 'Nico' } }));
  });

  it('still returns the result when the log cannot be written', async () => {
    listSubscriptions.mockResolvedValue([sub('a', ['trace'])]);
    recordPushSend.mockRejectedValue(new Error('db down'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await sendPush('trace', message)).toEqual({ recipients: 1, sent: 1, removed: 0, failed: 0 });
    expect(error).toHaveBeenCalledWith('[push] log write failed:', expect.any(Error));
    error.mockRestore();
  });

  it('works through more devices than one chunk', async () => {
    listSubscriptions.mockResolvedValue(Array.from({ length: 45 }, (_, i) => sub(String(i), ['message'])));
    expect((await sendPush('message', message)).sent).toBe(45);
  });
});

describe('notifyInBackground', () => {
  it('runs the send when there is no request scope, and never throws', async () => {
    listSubscriptions.mockRejectedValue(new Error('db down'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => notifyInBackground('trace', message)).not.toThrow();
    await vi.waitFor(() => expect(error).toHaveBeenCalled());
    error.mockRestore();
  });
});
