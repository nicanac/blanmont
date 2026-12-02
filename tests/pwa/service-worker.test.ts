import { describe, expect, it, vi } from 'vitest';
import { registerServiceWorker, unregisterServiceWorkers } from '@/app/lib/pwa/service-worker';

/** Registration and kill switch of public/sw.js (docs/pwa.md). */

const worker = (scriptURL: string) => ({ scriptURL }) as ServiceWorker;

function registration(scriptURL: string) {
  return {
    active: worker(scriptURL),
    waiting: null,
    installing: null,
    unregister: vi.fn(async () => true),
  } as unknown as ServiceWorkerRegistration & { unregister: ReturnType<typeof vi.fn> };
}

function fakeNavigator(container: Partial<ServiceWorkerContainer> | undefined): Navigator {
  return (container ? { serviceWorker: container } : {}) as Navigator;
}

function fakeCaches(names: string[]) {
  const keys = new Set(names);
  return {
    keys: vi.fn(async () => [...keys]),
    delete: vi.fn(async (name: string) => keys.delete(name)),
    names: () => [...keys],
  };
}

describe('registerServiceWorker', () => {
  it('registers /sw.js for the whole site and always revalidates it', async () => {
    const reg = registration('https://cc-blanmont.be/sw.js');
    const register = vi.fn(async () => reg);
    await expect(registerServiceWorker(fakeNavigator({ register }), true)).resolves.toBe(reg);
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' });
  });

  it('does nothing outside a secure context or without service worker support', async () => {
    const register = vi.fn();
    await expect(registerServiceWorker(fakeNavigator({ register }), false)).resolves.toBeNull();
    await expect(registerServiceWorker(fakeNavigator(undefined), true)).resolves.toBeNull();
    expect(register).not.toHaveBeenCalled();
  });

  it('swallows a refused registration: the site keeps working without a worker', async () => {
    const register = vi.fn(async () => {
      throw new DOMException('refused', 'SecurityError');
    });
    await expect(registerServiceWorker(fakeNavigator({ register }), true)).resolves.toBeNull();
  });
});

describe('unregisterServiceWorkers (kill switch)', () => {
  it('with no worker installed, only lists registrations and leaves Cache Storage alone', async () => {
    const getRegistrations = vi.fn(async () => []);
    const caches = fakeCaches(['blanmont-offline-v1']);
    await expect(
      unregisterServiceWorkers(fakeNavigator({ getRegistrations }), caches as unknown as CacheStorage),
    ).resolves.toBe(0);
    expect(caches.keys).not.toHaveBeenCalled();
  });

  it('removes our worker and its caches, never another worker or cache', async () => {
    const ours = registration('https://cc-blanmont.be/sw.js');
    const other = registration('https://cc-blanmont.be/firebase-messaging-sw.js');
    const caches = fakeCaches(['blanmont-offline-v1', 'blanmont-offline-v0', 'firebase-cache']);
    const removed = await unregisterServiceWorkers(
      fakeNavigator({ getRegistrations: vi.fn(async () => [ours, other]) }),
      caches as unknown as CacheStorage,
    );
    expect(removed).toBe(1);
    expect(ours.unregister).toHaveBeenCalledOnce();
    expect(other.unregister).not.toHaveBeenCalled();
    expect(caches.names()).toEqual(['firebase-cache']);
  });

  it('never throws, even when the browser refuses to list registrations', async () => {
    const getRegistrations = vi.fn(async () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    await expect(unregisterServiceWorkers(fakeNavigator({ getRegistrations }), undefined)).resolves.toBe(0);
    await expect(unregisterServiceWorkers(fakeNavigator(undefined), undefined)).resolves.toBe(0);
  });
});
