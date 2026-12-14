import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import { StarRow } from '@/app/traces/[id]/FeedbackList';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { RideKudosResult } from '@/app/components/ride-kudos/RideKudosResult';
import { RideKudosAction } from '@/app/components/ride-kudos/RideKudosAction';
import {
  votesWord,
  type RideKudosBallot,
  type RideKudosResult as Kudos,
} from '@/app/lib/ride-kudos';
import {
  RIDE_FEEDBACK_MAX_COMMENTS,
  rideDayLabel,
  type RideFeedbackSummary,
  type RideFeedbackTrace,
} from '@/app/lib/ride-review';

const label =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

const title =
  'text-pretty font-semiwide text-base font-extrabold leading-tight text-ink dark:text-snow';

/** "4,6" with the Belgian decimal comma. */
const formatAverage = (n: number): string =>
  n.toLocaleString('fr-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const reviewsWord = (n: number): string => `${n} avis`;

/** "Ana", "Ana & Bob", "Ana, Bob & Chloé": the riders of the day on one line. */
export const winnersLine = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} & ${names.at(-1)}`;

/**
 * The route's score for the folded sheet: the one trace's mean, else the mean of every review
 * of the ride's traces (each trace weighted by its review count), one decimal.
 */
export function rideScore(
  traces: readonly Pick<RideFeedbackTrace, 'average' | 'count'>[]
): { average: number; count: number } | null {
  const count = traces.reduce((n, t) => n + t.count, 0);
  if (count === 0) return null;
  const sum = traces.reduce((s, t) => s + t.average * t.count, 0);
  return { average: Math.round((sum / count) * 10) / 10, count };
}

/** Stars, mean and review count, tabular so the figures line up. */
function Score({
  average,
  count,
  className,
}: {
  average: number;
  count: number;
  className?: string;
}): React.ReactElement {
  return (
    <span className={`inline-flex items-center gap-2 tabular-nums ${className ?? ''}`}>
      <StarRow rating={Math.round(average)} className="size-3.5" />
      <span className="font-bold text-ink dark:text-snow">{formatAverage(average)}</span>
      <span className="text-[13px] text-ink-3 dark:text-snow-3">{reviewsWord(count)}</span>
    </span>
  );
}

/** The folded sheet's lead: the rider(s) of the day, faces overlapping, then the votes. */
function WinnersPeek({ result }: { result: Kudos }): React.ReactElement {
  const tie = result.winners.length > 1;
  return (
    <span className="flex min-w-0 items-center gap-3">
      {/* The names follow in text: the faces are decoration here. */}
      <span className="flex shrink-0" aria-hidden="true">
        {result.winners.slice(0, 3).map((w, i) => (
          <MemberAvatar
            key={w.memberId}
            name={w.name}
            photoUrl={w.photoUrl}
            width={96}
            sizes="36px"
            className={`size-9 text-xs ring-2 ring-paper-2 dark:ring-night-3 ${i > 0 ? '-ml-2.5' : ''}`}
          />
        ))}
      </span>
      <span className="min-w-0">
        <span className={`block ${title}`}>{winnersLine(result.winners.map((w) => w.name))}</span>
        <span className="mt-0.5 block text-[13px] text-ink-3 dark:text-snow-3">
          Coureur{tie ? 's' : ''} du jour
          {tie ? ' · ex æquo' : ` · ${votesWord(result.winners[0].votes)}`}
        </span>
      </span>
    </span>
  );
}

/**
 * Foot of the home cover, for a signed-in member with no review left to give, during the
 * ride's review window: a sheet tucked under the cover. Folded, it shows the rider(s) of the
 * day and the route's score; opened (native <details>: no client JS, its text stays findable
 * while folded), it unfolds into what the riders said: the rider of the day with the reasons
 * and the vote (or « Changer mon vote »), each trace's stars, up to five comments, then a link
 * to the trace for the rest.
 */
export default function RideFeedbackStrip({
  ride,
  ballot,
}: {
  ride: RideFeedbackSummary;
  /** The member's ballot for this ride (home-ride-review): vote, or « Changer mon vote ». */
  ballot?: RideKudosBallot;
}): React.ReactElement {
  const comments = ride.traces
    .flatMap((t) => t.comments.map((c) => ({ ...c, traceName: t.name })))
    .slice(0, RIDE_FEEDBACK_MAX_COMMENTS);
  const single = ride.traces.length === 1 ? ride.traces[0] : null;
  const score = rideScore(ride.traces);
  const day = rideDayLabel(ride.isoDate);

  return (
    <section aria-labelledby="retours-sortie-titre" className="text-sm">
      {/* No heading inside <summary> (screen readers drop it there): the outline keeps this one. */}
      <h2 id="retours-sortie-titre" className="sr-only">
        Retours de la sortie du {day}
      </h2>
      <details className="feedback-sheet group/sheet">
        {/* The whole fold is the target; its cue (« Tout voir » / « Replier ») sits by the label. */}
        <summary className="-m-2 block cursor-pointer list-none rounded-sm p-2 transition-colors hover:bg-ink/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:bg-snow/[0.04] [&::-webkit-details-marker]:hidden">
          <span className="flex items-center justify-between gap-4">
            <span className={label}>Retours · sortie du {day}</span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-bold text-brand-strong dark:text-brand-soft">
              <span className="group-open/sheet:hidden">Tout voir</span>
              <span className="hidden group-open/sheet:inline">Replier</span>
              <ChevronDownIcon
                className="size-4 transition-transform duration-300 ease-(--ease-plot) group-open/sheet:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </span>
          </span>

          <span className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {/* Folded: who and how good. Opened, the sheet says both in full below. */}
            <span className="min-w-0 group-open/sheet:hidden">
              {ride.riderOfTheDay ? (
                <WinnersPeek result={ride.riderOfTheDay} />
              ) : (
                <span className={title}>Ce que le peloton en a pensé</span>
              )}
            </span>
            <span className={`hidden group-open/sheet:inline ${title}`}>
              Ce que le peloton en a pensé
            </span>
            {score && <Score {...score} className="group-open/sheet:hidden" />}
          </span>
        </summary>

        <div className="pt-3">
          {ride.riderOfTheDay && <RideKudosResult result={ride.riderOfTheDay} />}

          {ballot && (
            <div className={ride.riderOfTheDay ? 'mt-1' : undefined}>
              <RideKudosAction eventId={ride.eventId} ballot={ballot} />
            </div>
          )}

          {ride.traces.length > 0 && (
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
                  <Score average={t.average} count={t.count} />
                </li>
              ))}
            </ul>
          )}

          {comments.length > 0 && (
            <ul className="mt-3 space-y-2.5">
              {comments.map((c, i) => (
                <li key={i}>
                  <figure className="border-l border-line-strong pl-3 dark:border-night-line-strong">
                    <blockquote className="text-pretty text-ink-2 dark:text-snow-2">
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
        </div>
      </details>
    </section>
  );
}
