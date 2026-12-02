/**
 * Registration and kill switch for public/sw.js (docs/pwa.md). Browser only.
 * Every call is feature-detected and never throws: a failure leaves the site as it is without
 * a worker, which is the normal state today.
 */

export const SW_URL = '/sw.js';
/** Prefix of every Cache Storage entry public/sw.js creates. */
export const SW_CACHE_PREFIX = 'blanmont-';

function hasServiceWorker(nav: Navigator): boolean {
  try {
    return 'serviceWorker' in nav && !!nav.serviceWorker;
  } catch {
    return false;
  }
}

/** Registers the worker for the whole site. Resolves null when unsupported or refused. */
export async function registerServiceWorker(
  nav: Navigator = navigator,
  secure: boolean = typeof window !== 'undefined' && window.isSecureContext,
): Promise<ServiceWorkerRegistration | null> {
  if (!secure || !hasServiceWorker(nav)) return null;
  try {
    // updateViaCache 'none': the browser checks sw.js on the network, so a fix or a kill switch
    // reaches every phone on its next visit.
    return await nav.serviceWorker.register(SW_URL, { scope: '/', updateViaCache: 'none' });
  } catch {
    return null;
  }
}

function isOurs(registration: ServiceWorkerRegistration): boolean {
  return [registration.active, registration.waiting, registration.installing].some((worker) => {
    if (!worker) return false;
    try {
      return new URL(worker.scriptURL).pathname === SW_URL;
    } catch {
      return false;
    }
  });
}

/**
 * Kill switch: unregisters public/sw.js and deletes its caches. Runs on every page load while the
 * PWA flag is off; with no worker installed (every production visitor today) it only lists the
 * registrations and stops. Resolves the number of workers removed.
 */
export async function unregisterServiceWorkers(
  nav: Navigator = navigator,
  cacheStorage: CacheStorage | undefined = typeof caches === 'undefined' ? undefined : caches,
): Promise<number> {
  if (!hasServiceWorker(nav)) return 0;
  try {
    const ours = (await nav.serviceWorker.getRegistrations()).filter(isOurs);
    if (ours.length === 0) return 0;
    await Promise.all(ours.map((registration) => registration.unregister()));
    if (cacheStorage) {
      const keys = await cacheStorage.keys();
      await Promise.all(keys.filter((key) => key.startsWith(SW_CACHE_PREFIX)).map((key) => cacheStorage.delete(key)));
    }
    return ours.length;
  } catch {
    return 0;
  }
}
