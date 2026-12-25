'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getUnreadCountAction as serverGetUnreadCountAction } from '@/app/actions/messages';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const getUnreadCountAction = viaPractice('getUnreadCountAction', () => serverGetUnreadCountAction);

/** Refreshed this often while the tab is visible; also on each navigation and when the tab comes back. */
const POLL_MS = 60_000;

/** Unread private messages of the signed-in member (navbar badge); 0 for a visitor. */
export function useUnreadMessages(enabled: boolean): number {
  const [count, setCount] = useState(0);
  const pathname = usePathname();

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = (): void => {
      if (document.visibilityState !== 'visible') return;
      getUnreadCountAction().then(
        (n) => alive && setCount(n),
        () => undefined
      );
    };
    load();
    const timer = window.setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [enabled, pathname]);

  // A signed-out visitor sees 0 even if a count from the previous session is still in state.
  return enabled ? count : 0;
}
