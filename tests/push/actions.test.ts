import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  requireSectionAccess: vi.fn(),
  recordActivity: vi.fn(),
  sendPush: vi.fn(),
  saveSubscription: vi.fn(),
  removeSubscription: vi.fn(),
  getDeviceTopics: vi.fn(),
}));
vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: m.getSessionUser }));
vi.mock('@/app/lib/auth/admin-access', () => ({ requireSectionAccess: m.requireSectionAccess }));
vi.mock('@/app/lib/logging/activityLogger', () => ({ recordActivity: m.recordActivity }));
vi.mock('@/app/lib/push/send', () => ({ sendPush: m.sendPush }));
vi.mock('@/app/lib/push/store', () => ({
  saveSubscription: m.saveSubscription,
  removeSubscription: m.removeSubscription,
  getDeviceTopics: m.getDeviceTopics,
}));
const { getSessionUser, requireSectionAccess, recordActivity, sendPush, saveSubscription, removeSubscription } = m;

import {
  getPushTopicsAction,
  removePushSubscriptionAction,
  savePushSubscriptionAction,
  sendAdminPushAction,
} from '@/app/actions/push';

const valid = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  keys: { p256dh: 'p', auth: 'a' },
  topics: ['sondage'],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', '1');
  vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'pub');
  getSessionUser.mockResolvedValue({ id: 'm1', name: 'Julie', role: ['Member'] });
  saveSubscription.mockResolvedValue({ success: true });
  recordActivity.mockResolvedValue('log_1');
});

describe('member actions', () => {
  it('require a session', async () => {
    getSessionUser.mockResolvedValue(null);
    expect(await savePushSubscriptionAction(valid)).toMatchObject({ success: false });
    expect(await removePushSubscriptionAction(valid.endpoint)).toMatchObject({ success: false });
    expect(await getPushTopicsAction(valid.endpoint)).toBeNull();
    expect(saveSubscription).not.toHaveBeenCalled();
  });

  it('save the device under the session member, never under an id from the input', async () => {
    expect(await savePushSubscriptionAction({ ...valid, memberId: 'someone-else' })).toEqual({ success: true });
    expect(saveSubscription).toHaveBeenCalledWith('m1', expect.not.objectContaining({ memberId: expect.anything() }));
  });

  it('refuse an endpoint outside the known push services', async () => {
    const result = await savePushSubscriptionAction({ ...valid, endpoint: 'https://169.254.169.254/x' });
    expect(result).toMatchObject({ success: false });
    expect(saveSubscription).not.toHaveBeenCalled();
  });

  it('refuse a save while push is off', async () => {
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', '');
    expect(await savePushSubscriptionAction(valid)).toMatchObject({ success: false });
  });

  it('forget a device of the session member only', async () => {
    expect(await removePushSubscriptionAction(valid.endpoint)).toEqual({ success: true });
    expect(removeSubscription).toHaveBeenCalledWith('m1', valid.endpoint);
    expect(await removePushSubscriptionAction(42)).toMatchObject({ success: false });
  });
});

describe('sendAdminPushAction', () => {
  beforeEach(() => {
    requireSectionAccess.mockResolvedValue({ id: 'admin1', name: 'Nico', role: ['Admin'] });
    sendPush.mockResolvedValue({ recipients: 3, sent: 3, removed: 0, failed: 0 });
  });

  it('is guarded by the notifications section', async () => {
    requireSectionAccess.mockRejectedValue(new Error('Accès refusé.'));
    await expect(sendAdminPushAction({ title: 'a', body: 'b' })).rejects.toThrow('Accès refusé.');
    expect(requireSectionAccess).toHaveBeenCalledWith('notifications');
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('sends to everyone on the message topic and logs it', async () => {
    const res = await sendAdminPushAction({ title: 'Sortie annulée', body: 'Pluie', url: '/calendrier' });
    expect(res).toMatchObject({ success: true, result: { sent: 3 } });
    expect(sendPush).toHaveBeenCalledWith('message', { title: 'Sortie annulée', body: 'Pluie', url: '/calendrier' }, undefined, { id: 'admin1', name: 'Nico' });
    expect(recordActivity).toHaveBeenCalledWith(expect.objectContaining({ category: 'admin', action: 'admin:push_message_sent' }));
  });

  it('sends a test only to the admin, and opens the home page when no link is given', async () => {
    await sendAdminPushAction({ title: 'a', body: 'b', target: 'me' });
    expect(sendPush).toHaveBeenCalledWith('message', { title: 'a', body: 'b', url: '/' }, 'admin1', { id: 'admin1', name: 'Nico' });
  });

  it('rejects an off-site link and reports missing keys', async () => {
    expect(await sendAdminPushAction({ title: 'a', body: 'b', url: 'https://evil.example' })).toMatchObject({ success: false });
    expect(sendPush).not.toHaveBeenCalled();
    sendPush.mockResolvedValue({ recipients: 0, sent: 0, removed: 0, failed: 0, skipped: 'not-configured' });
    expect(await sendAdminPushAction({ title: 'a', body: 'b' })).toMatchObject({ success: false });
    expect(recordActivity).not.toHaveBeenCalled();
  });
});
