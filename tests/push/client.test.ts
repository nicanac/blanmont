import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasOutdatedKey, subscribeDevice, urlBase64ToBytes } from '@/app/lib/push/client';

describe('urlBase64ToBytes', () => {
  it('decodes a base64url VAPID key, padding and url alphabet included', () => {
    // "\xfb\xff" = "-_8" in base64url (no padding), "+/8=" in base64.
    expect([...urlBase64ToBytes('-_8')]).toEqual([0xfb, 0xff]);
    expect([...urlBase64ToBytes('aGk')]).toEqual([104, 105]);
  });
});

const withKey = (key: string | null) =>
  ({
    options: { applicationServerKey: key === null ? null : urlBase64ToBytes(key).buffer },
    unsubscribe: vi.fn().mockResolvedValue(true),
  }) as unknown as PushSubscription;

describe('hasOutdatedKey', () => {
  it('compares the key the browser used with the key of the site', () => {
    expect(hasOutdatedKey(withKey('aGk'), 'aGk')).toBe(false);
    expect(hasOutdatedKey(withKey('aGo'), 'aGk')).toBe(true);
    expect(hasOutdatedKey(withKey('aGkh'), 'aGk')).toBe(true);
  });

  it('trusts a browser that does not expose the key', () => {
    expect(hasOutdatedKey(withKey(null), 'aGk')).toBe(false);
  });
});

describe('subscribeDevice', () => {
  const setup = (existing: PushSubscription | null) => {
    const fresh = withKey('aGk');
    const subscribe = vi.fn().mockResolvedValue(fresh);
    vi.stubGlobal('Notification', { requestPermission: vi.fn().mockResolvedValue('granted') });
    vi.stubGlobal('navigator', {
      serviceWorker: {
        ready: Promise.resolve({
          pushManager: { getSubscription: vi.fn().mockResolvedValue(existing), subscribe },
        }),
      },
    });
    return { fresh, subscribe };
  };
  afterEach(() => vi.unstubAllGlobals());

  it('keeps a subscription made with the current key', async () => {
    const existing = withKey('aGk');
    const { subscribe } = setup(existing);
    expect(await subscribeDevice('aGk')).toBe(existing);
    expect(subscribe).not.toHaveBeenCalled();
  });

  it('replaces a subscription made with an old key', async () => {
    const existing = withKey('aGo');
    const { fresh, subscribe } = setup(existing);
    expect(await subscribeDevice('aGk')).toBe(fresh);
    expect(existing.unsubscribe).toHaveBeenCalledBefore(subscribe);
  });
});
