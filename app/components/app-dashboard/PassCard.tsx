import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, QrCodeIcon } from '@heroicons/react/24/outline';

/**
 * « Mon pass » block of the app dashboard (docs/pwa.md « Mon tableau »): one tap to the member
 * card and its check-in QR code. Members only (the loader never builds it for a guest).
 */
export default function PassCard({ memberName }: { memberName: string }): React.ReactElement {
  return (
    <section
      aria-labelledby="tableau-pass-title"
      className="border-b border-line bg-paper py-8 dark:border-night-line dark:bg-night"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Link
          href="/profile/pass"
          className="neatline group flex min-h-[44px] items-center gap-4 bg-white p-5 transition-colors hover:bg-paper-2 dark:bg-night-2 dark:hover:bg-night-3"
        >
          <QrCodeIcon className="size-10 shrink-0 text-brand dark:text-brand-soft" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Carte de membre
            </span>
            <h2
              id="tableau-pass-title"
              className="mt-0.5 font-semiwide text-lg font-extrabold uppercase leading-tight text-ink dark:text-snow"
            >
              Mon pass
            </h2>
            {memberName && (
              <span className="mt-1 block truncate text-sm text-ink-2 dark:text-snow-2">
                {memberName} · QR de pointage et contact ICE
              </span>
            )}
          </span>
          <ArrowRightIcon
            className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 dark:text-snow-3"
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
}
