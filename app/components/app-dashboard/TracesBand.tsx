import React from 'react';
import Link from 'next/link';
import WeekendTraces from '@/app/features/sondage/components/WeekendTraces';
import type { WeekendTrace } from '@/app/lib/poll-share';
import type { TraceRoute } from '@/app/lib/trace-route';

/**
 * « Traces du week-end » block of the app dashboard (docs/pwa.md « Mon tableau »): the same trace
 * maps and GPX links as the weekend poll page, in a band of their own. Members only.
 */
export default function TracesBand({
  traces,
}: {
  traces: ReadonlyArray<WeekendTrace & { route: TraceRoute | null }>;
}): React.ReactElement {
  return (
    <section className="border-b border-line bg-paper py-8 dark:border-night-line dark:bg-night">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        {traces.length > 0 ? (
          <WeekendTraces traces={traces} />
        ) : (
          <div className="neatline bg-white p-5 dark:bg-night-2">
            <h2 className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Tracés GPS du week-end
            </h2>
            <p className="mt-2 text-sm text-ink-2 dark:text-snow-2">
              Pas encore de tracé publié pour ce week-end.
            </p>
            <Link
              href="/traces"
              className="mt-3 inline-flex min-h-[44px] items-center text-sm font-semibold text-brand underline-offset-[0.3em] hover:underline dark:text-brand-soft"
            >
              Voir toutes les traces du club
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
