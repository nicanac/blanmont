'use client';

import { useSyncExternalStore } from 'react';

const neverChanges = (): (() => void) => () => {};

/** Whether shortcuts read « ⌘ » (Apple) or « Ctrl ». False on the server and until hydration. */
export function useIsMac(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => false
  );
}
