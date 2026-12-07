import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/20/solid';
import { StarRow } from '@/app/traces/[id]/FeedbackList';
import { rideDayLabel, type RideFeedbackSummary } from '@/app/lib/ride-review';

const label =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

/** "4,6" with the Belgian decimal comma. */
const formatAverage = (n: number): string =>
  n.toLocaleString('fr-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const reviewsWord = (n: number): string => `${n} avis`;

/**
 * Foot of the home cover, for a signed-in member with no review left to give, during the
 * ride's review window: what the riders thought of last weekend's route, as the stars they
 * gave and their latest words. Server component; the full list stays on /traces/[id].
 */
export default function RideFeedbackStrip({
  ride,
}: {
  ride: RideFeedbackSummary;
}): React.ReactElement {
  const comments = ride.traces
    .flatMap((t) => t.comments.map((c) => ({ ...c, traceName: t.name })))
    .slice(0, 2);
  const single = ride.traces.length === 1 ? ride.traces[0] : null;

  return (
    <section aria-labelledby="retours-sortie-titre" className="text-sm">
      <p className={label}>Retours · sortie du {rideDayLabel(ride.isoDate)}</p>
      <h2
        id="retours-sortie-titre"
        className="mt-1.5 text-pretty font-semiwide text-base font-extrabold leading-tight text-ink dark:text-snow"
      >
        Ce que le peloton en a pensé
      </h2>

      <ul className="mt-3 divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
        {ride.traces.map((t) => (
          <li
            key={t.traceId}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2"
          >
            <Link
              href={`/traces/${t.traceId}`}
              className="min-w-0 font-semibold text-ink underline decoration-line-strong decoration-1 underline-offset-4 transition-colors hover:decoration-brand dark:text-snow dark:decoration-night-line-strong"
            >
              {t.label ? `${t.label} · ` : ''}
              {t.name}
            </Link>
            <span className="inline-flex items-center gap-2 tabular-nums">
              <StarRow rating={Math.round(t.average)} className="size-3.5" />
              <span className="font-bold text-ink dark:text-snow">{formatAverage(t.average)}</span>
              <span className="text-[13px] text-ink-3 dark:text-snow-3">{reviewsWord(t.count)}</span>
            </span>
          </li>
        ))}
      </ul>

      {comments.length > 0 && (
        <ul className="mt-3 space-y-2.5">
          {comments.map((c, i) => (
            <li key={i}>
              <figure className="border-l border-line-strong pl-3 dark:border-night-line-strong">
                <blockquote className="line-clamp-3 text-pretty text-ink-2 dark:text-snow-2">
                  « {c.text} »
                </blockquote>
                <figcaption className="mt-0.5 text-[13px] text-ink-3 dark:text-snow-3">
                  {c.author ?? 'Un coureur'}
                  {!single && ` · ${c.traceName}`}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}

      {single && (
        <Link
          href={`/traces/${single.traceId}`}
          className="group mt-1 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-brand-strong transition-colors hover:text-brand dark:text-brand-soft"
        >
          Tous les avis sur ce parcours
          <ArrowRightIcon
            className="size-4 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-1 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </Link>
      )}
    </section>
  );
}
