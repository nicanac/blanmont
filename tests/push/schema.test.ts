import { describe, expect, it } from 'vitest';
import { AdminPushMessageSchema, PushSubscriptionSchema, isAllowedPushEndpoint } from '@/app/lib/push/schema';

const keys = { p256dh: 'BPublicKey', auth: 'authsecret' };

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('accepts the push service %s', (endpoint) => expect(isAllowedPushEndpoint(endpoint)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc', // not https
    'https://evil.example/fcm.googleapis.com',
    'https://fcm.googleapis.com.evil.example/abc', // suffix trick
    'https://notfcm.googleapis.com.example/abc',
    'https://169.254.169.254/latest/meta-data',
    'not a url',
    '',
  ])('refuses %s (the server would POST to it)', (endpoint) => expect(isAllowedPushEndpoint(endpoint)).toBe(false));
});

describe('PushSubscriptionSchema', () => {
  const endpoint = 'https://fcm.googleapis.com/fcm/send/abc';

  it('accepts a subscription with known topics', () => {
    expect(PushSubscriptionSchema.safeParse({ endpoint, keys, topics: ['sondage', 'trace'] }).success).toBe(true);
  });

  it('needs at least one topic, no repeat, no unknown topic and both keys', () => {
    expect(PushSubscriptionSchema.safeParse({ endpoint, keys, topics: [] }).success).toBe(false);
    expect(PushSubscriptionSchema.safeParse({ endpoint, keys, topics: ['trace', 'trace'] }).success).toBe(false);
    expect(PushSubscriptionSchema.safeParse({ endpoint, keys, topics: ['promo'] }).success).toBe(false);
    expect(PushSubscriptionSchema.safeParse({ endpoint, keys: { p256dh: 'x' }, topics: ['trace'] }).success).toBe(false);
  });
});

describe('AdminPushMessageSchema', () => {
  it('trims, defaults the link to empty and the target to everyone', () => {
    expect(AdminPushMessageSchema.parse({ title: '  Sortie annulée ', body: 'Pluie' })).toEqual({
      title: 'Sortie annulée',
      body: 'Pluie',
      url: '',
      target: 'all',
    });
  });

  it('keeps the link on the site', () => {
    expect(AdminPushMessageSchema.safeParse({ title: 'a', body: 'b', url: '/calendrier' }).success).toBe(true);
    expect(AdminPushMessageSchema.safeParse({ title: 'a', body: 'b', url: 'https://evil.example' }).success).toBe(false);
    expect(AdminPushMessageSchema.safeParse({ title: 'a', body: 'b', url: '//evil.example' }).success).toBe(false);
  });

  it('limits the lengths and requires title and message', () => {
    expect(AdminPushMessageSchema.safeParse({ title: 'x'.repeat(61), body: 'b' }).success).toBe(false);
    expect(AdminPushMessageSchema.safeParse({ title: 'a', body: 'x'.repeat(181) }).success).toBe(false);
    expect(AdminPushMessageSchema.safeParse({ title: ' ', body: 'b' }).success).toBe(false);
  });
});
