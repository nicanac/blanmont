'use client';

import { useEffect } from 'react';
import { isPwaEnabled } from '@/app/lib/pwa/config';
import { startInstallPromptCapture } from '@/app/lib/pwa/install-prompt';
import { registerServiceWorker, unregisterServiceWorkers } from '@/app/lib/pwa/service-worker';

// Listen for `beforeinstallprompt` as soon as this chunk loads (it can fire before hydration).
// Flag off: no listener, so Chrome behaves exactly as it does today.
if (typeof window !== 'undefined' && isPwaEnabled()) startInstallPromptCapture();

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
 * that never had one). Renders nothing.
 */
export default function PwaRegistrar(): null {
  useEffect(
    () =>
      afterLoad(() => {
        if (isPwaEnabled()) void registerServiceWorker();
        else void unregisterServiceWorkers();
      }),
    [],
  );
  return null;
}
