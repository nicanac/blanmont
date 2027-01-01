'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';
import { ArrowPathIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { failedInBrowser, useErrorRetry } from '@/app/hooks/useErrorRetry';
import { reportErrorPage } from '@/app/lib/logging/report-error';
import AdminLoading from './loading';

/**
 * Error boundary of the back-office. It renders inside `app/admin/layout.tsx`, so the sidebar and
 * the topbar stay on screen and an officer can move to another section instead of being dumped
 * on the public error page. The error is reported to Sentry. A page whose answer was cut on the way (after saving a
 * ride, for instance) is asked again once by itself, behind the usual loading sheet; the card only shows if that fails.
 */
export default function AdminError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { recovering, retrying, retryNow } = useErrorRetry(error, retry);

  useEffect(() => {
    console.error('Admin error boundary caught:', error);
    Sentry.captureException(error);
  }, [error]);

  // Only what the member really sees: an error the automatic retry repaired is not one.
  useEffect(() => {
    if (!recovering) reportErrorPage(error);
  }, [error, recovering]);

  if (recovering) return <AdminLoading />;

  return (
    <div role="alert" className="neatline mx-auto my-10 max-w-xl space-y-5 bg-white p-8 dark:bg-night-2">
      <h1 className="font-wide text-2xl font-extrabold uppercase leading-[0.95] text-ink dark:text-snow">
        Cette section a rencontré une erreur
      </h1>
      <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">
        <ExclamationTriangleIcon className="mr-1 inline size-4 -translate-y-px text-brand" aria-hidden="true" />
        {failedInBrowser(error)
          ? 'La page n’a pas pu se charger entièrement, souvent à cause d’une coupure de connexion. Si vous veniez d’enregistrer, réessayez puis vérifiez la liste avant de recommencer.'
          : 'Le reste du back-office reste utilisable : relancez la section ou ouvrez le tableau de bord.'}
      </p>
      {error.digest && (
        <p className="font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3">
          Code d&apos;incident : <span className="select-all text-ink dark:text-snow">{error.digest}</span>
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={retryNow}
          disabled={retrying}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-brand px-6 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong disabled:opacity-50"
        >
          <ArrowPathIcon className="size-4" aria-hidden="true" />
          {retrying ? 'Nouvelle tentative…' : 'Réessayer'}
        </button>
        <Link
          href="/admin"
          className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-ink px-6 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-ink hover:text-white dark:border-snow-2 dark:text-snow dark:hover:bg-snow dark:hover:text-night"
        >
          Tableau de bord
        </Link>
      </div>
    </div>
  );
}
