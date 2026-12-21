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

/** Commit this bundle was built from (next.config.ts). Empty off Vercel: no update check. */
const CLIENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? '';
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
 * that never had one). On every return to the app (visibilitychange), compares this bundle's build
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

      if (!CLIENT_BUILD_ID || promptShown) return;
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const { version, buildId } = (await res.json()) as { version: string; buildId: string | null };
        if (!buildId || buildId === CLIENT_BUILD_ID) return;
        promptShown = true;
        toast(`Nouvelle version disponible (v${version})`, {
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
