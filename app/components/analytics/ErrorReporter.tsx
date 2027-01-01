'use client';

import { useEffect, useRef } from 'react';
import { useSonner } from 'sonner';
import { flushErrorReports, reportBrowserError, reportRefusal } from '@/app/lib/logging/report-error';

/**
 * Mounted once in the root layout: errors nothing caught, and every red message the site shows in a corner of the
 * screen, go to the journal. Messages written inside a form call `reportRefusal` themselves. Renders nothing.
 */
export default function ErrorReporter(): null {
  const { toasts } = useSonner();
  const seen = useRef(new Set<string>());

  useEffect(() => {
    for (const toast of toasts) {
      if (toast.type !== 'error' || typeof toast.title !== 'string') continue;
      const key = `${toast.id}|${toast.title}`;
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      reportRefusal(toast.title);
    }
  }, [toasts]);

  useEffect(() => {
    flushErrorReports();
    const onError = (event: ErrorEvent): void => reportBrowserError(event.error ?? event.message);
    const onRejection = (event: PromiseRejectionEvent): void => reportBrowserError(event.reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('online', flushErrorReports);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('online', flushErrorReports);
    };
  }, []);

  return null;
}
