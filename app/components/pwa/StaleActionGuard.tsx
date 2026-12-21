'use client';

import { useEffect } from 'react';
import { ACTION_NOT_FOUND_HEADER, showStaleVersionToast } from '@/app/lib/stale-action';

/**
 * Mounted once in the root layout (docs/pwa.md « Stale tabs and Server Actions »).
 *
 * After a deploy, a tab opened before it still calls Server Action ids that no longer exist. Every
 * call site catches that error and shows its own message ("Réessayez dans un instant"), which
 * never helps: only a reload does. This watches the Server Action responses (the server marks the
 * unknown id with a header) and offers the reload once, whichever form was submitted. Renders
 * nothing and never alters a request or a response.
 */
export default function StaleActionGuard(): null {
  useEffect(() => {
    const original = window.fetch;
    const guarded: typeof window.fetch = async (...args) => {
      const response = await original.apply(window, args);
      if (response.headers.get(ACTION_NOT_FOUND_HEADER) === '1') showStaleVersionToast();
      return response;
    };
    window.fetch = guarded;
    return () => {
      // Another wrapper (Sentry) may have been stacked on top: only undo our own.
      if (window.fetch === guarded) window.fetch = original;
    };
  }, []);
  return null;
}
