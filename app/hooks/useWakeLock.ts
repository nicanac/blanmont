'use client';

import { useEffect, useState } from 'react';

/** The part of the Screen Wake Lock API this hook uses (not in every TS DOM lib yet). */
interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}
interface WakeLockLike {
  request: (type: 'screen') => Promise<WakeLockSentinelLike>;
}

/**
 * Keeps the screen on while `active` (the full-screen QR at the start line), so the phone
 * does not dim while the captain scans. The browser releases the lock when the page is
 * hidden; it is taken again when the page comes back. Feature-detected and silent: where
 * the API is missing or refused (battery saver, iOS < 16.4), nothing happens.
 * Returns true while a lock is held.
 */
export function useWakeLock(active: boolean): boolean {
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const wakeLock = (typeof navigator !== 'undefined'
      ? (navigator as Navigator & { wakeLock?: WakeLockLike }).wakeLock
      : undefined);
    if (!active || !wakeLock) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async (): Promise<void> => {
      try {
        const lock = await wakeLock.request('screen');
        if (cancelled) {
          void lock.release().catch(() => {});
          return;
        }
        sentinel = lock;
        setHeld(true);
      } catch {
        setHeld(false);
      }
    };

    const onVisibility = (): void => {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) void acquire();
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => {});
      sentinel = null;
      setHeld(false);
    };
  }, [active]);

  return held;
}
