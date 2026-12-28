'use client';

import { useCallback, useEffect, useState } from 'react';

/** After one automatic retry, the next errors within this delay are shown at once: a page that is really broken must not loop. */
const AUTO_RETRY_PAUSE_MS = 30_000;
/** How long the automatic retry may take before the error card is shown anyway. */
const AUTO_RETRY_LIMIT_MS = 10_000;

let lastAutoRetry = -Infinity;

/** A server error carries a digest. Without one the page failed in the browser, most often an answer cut on the way (#655). */
export const failedInBrowser = (error: unknown): boolean =>
  !(error instanceof Error && 'digest' in error && error.digest);

/**
 * Recovery of an `error.tsx` boundary. `retry` asks the server for the page again (Next's `reset` only draws the same
 * broken answer once more). An error of the browser is retried once without a click: `recovering` is true meanwhile.
 */
export function useErrorRetry(error: unknown, retry: () => void): { recovering: boolean; retrying: boolean; retryNow: () => void } {
  // The error being retried, compared by identity: a retry that fails brings a new error, and the card shows.
  const [recoveringFrom, setRecoveringFrom] = useState<{ error: unknown } | null>(() =>
    failedInBrowser(error) && Date.now() - lastAutoRetry > AUTO_RETRY_PAUSE_MS ? { error } : null
  );
  const [retrying, setRetrying] = useState(false);
  const recovering = recoveringFrom !== null && recoveringFrom.error === error;

  useEffect(() => {
    if (!recoveringFrom) return;
    lastAutoRetry = Date.now();
    retry();
    const timer = setTimeout(() => setRecoveringFrom(null), AUTO_RETRY_LIMIT_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per boundary: `retry` changes identity with each render of it
  }, [recoveringFrom]);

  useEffect(() => {
    if (!retrying) return;
    const timer = setTimeout(() => setRetrying(false), 2000);
    return () => clearTimeout(timer);
  }, [retrying]);

  const retryNow = useCallback(() => {
    setRetrying(true);
    retry();
  }, [retry]);

  return { recovering, retrying, retryNow };
}
