import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  sendNotification: vi.fn(),
  setVapidDetails: vi.fn(),
  listSubscriptions: vi.fn(),
  removeSubscription: vi.fn(),
}));
vi.mock('web-push', () => ({
  sendNotification: m.sendNotification,
  setVapidDetails: m.setVapidDetails,
}));
vi.mock('next/server', () => ({
  after: vi.fn(() => {
    throw new Error('outside a request scope');
  }),
}));
vi.mock('@/app/lib/push/store', () => ({
  listSubscriptions: m.listSubscriptions,
  removeSubscription: m.removeSubscription,
}));
const { sendNotification, setVapidDetails, listSubscriptions, removeSubscription } = m;

import {
  notifyInBackground,
  notifyMemberInBackground,
  sendPush,
  sendPushToMember,
} from '@/app/lib/push/send';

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
});

describe('sendPush', () => {
  it('does nothing without VAPID keys', async () => {
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    expect(await sendPush('sondage', message)).toMatchObject({
      skipped: 'not-configured',
      sent: 0,
    });
    expect(listSubscriptions).not.toHaveBeenCalled();
  });

  it('sends only to devices subscribed to the topic, with the topic as tag', async () => {
    listSubscriptions.mockResolvedValue([
      sub('a', ['sondage']),
      sub('b', ['trace']),
      sub('c', ['sondage', 'trace']),
    ]);
    const result = await sendPush('sondage', message);
    expect(result).toEqual({ recipients: 2, sent: 2, removed: 0, failed: 0 });
    expect(sendNotification).toHaveBeenCalledTimes(2);
    expect(JSON.parse(sendNotification.mock.calls[0][1])).toEqual({ ...message, tag: 'sondage' });
    expect(setVapidDetails).toHaveBeenCalledWith('https://blanmont.vercel.app', 'pub', 'priv');
  });

  it('deletes a subscription the push service no longer knows (404 / 410) and counts other errors', async () => {
    listSubscriptions.mockResolvedValue([
      sub('gone', ['trace']),
      sub('missing', ['trace']),
      sub('down', ['trace']),
      sub('ok', ['trace']),
    ]);
    sendNotification.mockImplementation(async (target: { endpoint: string }) => {
      if (target.endpoint.endsWith('gone'))
        throw Object.assign(new Error('gone'), { statusCode: 410 });
      if (target.endpoint.endsWith('missing'))
        throw Object.assign(new Error('nf'), { statusCode: 404 });
      if (target.endpoint.endsWith('down'))
        throw Object.assign(new Error('boom'), { statusCode: 500 });
      return { statusCode: 201 };
    });
    const result = await sendPush('trace', message);
    expect(result).toEqual({ recipients: 4, sent: 1, removed: 2, failed: 1 });
    expect(removeSubscription).toHaveBeenCalledTimes(2);
    expect(removeSubscription).toHaveBeenCalledWith(
      'm1',
      'https://fcm.googleapis.com/fcm/send/gone'
    );
  });

  it('sends a test to one member whatever the topics of their devices', async () => {
    listSubscriptions.mockResolvedValue([sub('a', ['trace'], 'me')]);
    const result = await sendPush('message', message, 'me');
    expect(listSubscriptions).toHaveBeenCalledWith('me');
    expect(result.sent).toBe(1);
  });

  it('sends a personal notification only to the member’s devices that receive the topic', async () => {
    listSubscriptions.mockResolvedValue([
      sub('phone', ['avis', 'trace'], 'm7'),
      sub('laptop', ['trace'], 'm7'),
    ]);
    const result = await sendPushToMember('avis', message, 'm7');
    expect(listSubscriptions).toHaveBeenCalledWith('m7');
    expect(result).toEqual({ recipients: 1, sent: 1, removed: 0, failed: 0 });
    expect(sendNotification.mock.calls[0][0].endpoint).toMatch(/phone$/);
    expect(JSON.parse(sendNotification.mock.calls[0][1]).tag).toBe('avis');
  });

  it('keeps a push one day by default, or as long as asked within the 28-day limit', async () => {
    listSubscriptions.mockResolvedValue([sub('phone', ['avis'], 'm7')]);
    await sendPushToMember('avis', message, 'm7');
    await sendPushToMember('avis', message, 'm7', { ttlSeconds: 4 * 86_400 });
    await sendPushToMember('avis', message, 'm7', { ttlSeconds: 90 * 86_400 });
    expect(sendNotification.mock.calls.map((c) => c[2].TTL)).toEqual([86_400, 4 * 86_400, 28 * 86_400]);
  });

  it('sends nothing personal while VAPID keys are missing', async () => {
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    expect(await sendPushToMember('avis', message, 'm7')).toMatchObject({
      skipped: 'not-configured',
    });
    expect(listSubscriptions).not.toHaveBeenCalled();
  });

  it('works through more devices than one chunk', async () => {
    listSubscriptions.mockResolvedValue(
      Array.from({ length: 45 }, (_, i) => sub(String(i), ['message']))
    );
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

describe('notifyMemberInBackground (private messages)', () => {
  it('reaches only that member’s devices that kept « Messages privés » on', async () => {
    listSubscriptions.mockResolvedValue([
      sub('phone', ['prive', 'sondage'], 'paul'),
      sub('laptop', ['sondage'], 'paul'),
    ]);
    notifyMemberInBackground('paul', 'prive', message);
    await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledTimes(1));
    expect(listSubscriptions).toHaveBeenCalledWith('paul');
    expect(JSON.parse(sendNotification.mock.calls[0][1])).toEqual({ ...message, tag: 'prive' });
  });

  it('runs in the background and never throws', async () => {
    listSubscriptions.mockRejectedValue(new Error('RTDB down'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => notifyMemberInBackground('paul', 'prive', message)).not.toThrow();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    spy.mockRestore();
  });
});
