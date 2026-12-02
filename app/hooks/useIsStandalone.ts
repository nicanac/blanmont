'use client';

import { useSyncExternalStore } from 'react';
import { isStandaloneDisplay, subscribeDisplayMode } from '@/app/lib/pwa/display-mode';

/**
 * True inside the installed phone app (docs/pwa.md). Always false on the server and during
 * hydration, so app-only UI appears right after hydration without a mismatch.
 */
export function useIsStandalone(): boolean {
  return useSyncExternalStore(
    (listener) => subscribeDisplayMode(listener),
    () => isStandaloneDisplay(),
    () => false
  );
}
