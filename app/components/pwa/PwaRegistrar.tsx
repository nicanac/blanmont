'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { isPwaEnabled } from '@/app/lib/pwa/config';
import { startInstallPromptCapture } from '@/app/lib/pwa/install-prompt';
import { registerServiceWorker, unregisterServiceWorkers } from '@/app/lib/pwa/service-worker';
import { UPDATE_TOAST_ID } from '@/app/lib/stale-action';

// Listen for `beforeinstallprompt` as soon as this chunk loads (it can fire before hydration).
// Flag off: no listener, so Chrome behaves exactly as it does today.
if (typeof window !== 'undefined' && isPwaEnabled()) startInstallPromptCapture();

/** Commit and version this bundle was built from (next.config.ts). The commit is empty when Docker does not pass it. */
const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? '';
const CLIENT_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? '';

/**
 * True when the server runs another release than this bundle: the commits when both sides know
 * theirs, else the versions (every production deploy bumps the version).
 */
export function isNewerDeploy(
  server: { version?: string; buildId?: string | null },
  client: { version: string; buildId: string } = { version: CLIENT_VERSION, buildId: CLIENT_BUILD_ID }
): boolean {
  if (server.buildId && client.buildId) return server.buildId !== client.buildId;
  return Boolean(server.version && client.version) && server.version !== client.version;
}
/** At most one check per 5 minutes, so switching apps back and forth does not hammer the API. */
export const UPDATE_CHECK_COOLDOWN_MS = 5 * 60 * 1000;

/** Runs `task` once the page has finished loading, so the worker never competes with it. */
function afterLoad(task: () => void): () => void {
  if (document.readyState === 'complete') {
    task();
    return () => {};
  }
  window.addEventListener('load', task, { once: true });
  return () => window.removeEventListener('load', task);
}

/**
 * Mounted once in the root layout (docs/pwa.md). Flag on: registers public/sw.js after load.
 * Flag off: kill switch, removes a worker left by an earlier enabled build (a no-op for a browser
 * that never had one). On every return to the app (visibilitychange), compares this bundle's build or version
 * with /api/version and offers a reload when a newer deploy is live. Renders nothing.
 */
export default function PwaRegistrar(): null {
  useEffect(() => {
    let registration: ServiceWorkerRegistration | null = null;
    let lastCheckedAt = 0;
    let promptShown = false;

    const checkForUpdate = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCheckedAt < UPDATE_CHECK_COOLDOWN_MS) return;
      lastCheckedAt = now;

      // Byte-check sw.js too, so a worker or offline.html change installs without a full visit.
      void registration?.update().catch(() => {});

      if ((!CLIENT_BUILD_ID && !CLIENT_VERSION) || promptShown) return;
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const server = (await res.json()) as { version: string; buildId: string | null };
        if (!isNewerDeploy(server)) return;
        promptShown = true;
        toast(`Nouvelle version disponible (v${server.version})`, {
          id: UPDATE_TOAST_ID,
          duration: Infinity,
          action: { label: 'Mettre à jour', onClick: () => window.location.reload() },
        });
      } catch {
        // Offline or a transient network error: try again on the next resume.
      }
    };

    const cancelLoad = afterLoad(() => {
      if (isPwaEnabled()) {
        void registerServiceWorker().then((reg) => {
          registration = reg;
        });
      } else {
        void unregisterServiceWorkers();
      }
    });
    const onVisibilityChange = (): void => void checkForUpdate();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelLoad();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);
  return null;
}
