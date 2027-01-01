'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import { reportErrorPage } from '@/app/lib/logging/report-error';

/**
 * Global error boundary that catches errors in root layout.
 * Replaces the full document shell in case of fatal error with an accessible fallback.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  /** Asks the server again, then draws the page: `reset` would draw the same broken answer. */
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    reportErrorPage(error);
  }, [error]);
  return (
    <html lang="fr">
      <body className="min-h-screen bg-night text-snow flex flex-col items-center justify-center p-6 font-sans antialiased">
        <div className="w-full max-w-md text-center space-y-6 rounded-lg border border-night-line bg-night-2 p-8 shadow-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-brand/15 border border-brand/30 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-brand-soft">
            <span>CC Saint-Martin Blanmont</span>
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white">
              Erreur Critique
            </h1>
            <p className="text-sm text-snow-2 leading-relaxed">
              Une erreur inattendue a interrompu l&apos;application. Veuillez recharger la page.
            </p>
          </div>

          <div className="pt-2 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="w-full inline-flex items-center justify-center rounded-md bg-brand hover:bg-brand-strong text-white px-6 py-3 text-xs font-semibold uppercase tracking-wider transition-colors shadow-md"
            >
              Recharger l&apos;application
            </button>
            {/* Plain anchor on purpose: this boundary replaces the root layout, so next/link may have no router context. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="w-full inline-flex items-center justify-center rounded-md border border-night-line bg-white/5 hover:bg-white/10 text-snow px-6 py-3 text-xs font-semibold uppercase tracking-wider transition-colors"
            >
              Retour au site
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
