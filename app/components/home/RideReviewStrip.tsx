'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/20/solid';
import { TraceReviewForm } from '@/app/components/traces/TraceReviewForm';
import { RideKudosForm } from '@/app/components/ride-kudos/RideKudosForm';
import { skipRideReviewAction as serverSkipRideReviewAction } from '@/app/actions/ride-review';
import {
  kudosQuestionKey,
  rideDayLabel,
  traceQuestionKey,
  type RideReviewRequest,
  type RideReviewTrace,
} from '@/app/lib/ride-review';
import type { RideKudosBallot } from '@/app/lib/ride-kudos';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const skipRideReviewAction = viaPractice('skipRideReviewAction', () => serverSkipRideReviewAction);

const label =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

/** "96 km · 1 240 m D+" with tabular figures; null when the trace has no figures. */
function traceFigures(distanceKm?: number, elevationM?: number): string | null {
  const parts: string[] = [];
  if (distanceKm) parts.push(`${Math.round(distanceKm)} km`);
  if (elevationM) parts.push(`${Math.round(elevationM).toLocaleString('fr-BE')} m D+`);
  return parts.length ? parts.join(' · ') : null;
}

/** One question of the strip: a trace to rate, or the ride's « Coureur du jour » vote. */
type Step =
  | { id: string; ride: RideReviewRequest; kind: 'trace'; trace: RideReviewTrace }
  | { id: string; ride: RideReviewRequest; kind: 'kudos'; ballot: RideKudosBallot };

/**
 * Foot of the home cover (and top of /mon-tableau) for a signed-in member who rode last weekend:
 * "who was the rider of the day?" first (one tap, open only this week), then "how was the
 * route?" with the route-sheet stars right there. One tap on a star opens the comment in place;
 * the review is the same as on /traces/[id]. Several traces (or rides) come one after the other.
 * "Pas cette fois" passes the current question for good (cookie read by the home page); the
 * other questions still come.
 */
export default function RideReviewStrip({
  requests,
  lead,
}: {
  requests: RideReviewRequest[];
  /** Shown above the question and stays once all are answered (the rider of the day so far). */
  lead?: React.ReactNode;
}): React.ReactElement | null {
  // Flatten to the vote, then one step per trace, newest ride first (the loader's order). The
  // vote leads: behind a trace review it was never seen by a member who did not rate the route.
  const steps: Step[] = requests.flatMap((ride): Step[] => [
    ...(ride.kudos
      ? [{ id: kudosQuestionKey(ride.eventId), ride, kind: 'kudos', ballot: ride.kudos } as Step]
      : []),
    ...ride.traces.map(
      (trace): Step => ({ id: traceQuestionKey(ride.eventId, trace.traceId), ride, kind: 'trace', trace })
    ),
  ]);
  const [done, setDone] = useState<string[]>([]);
  const [passed, setPassed] = useState<string[]>([]);
  const [thanked, setThanked] = useState<Step['kind'] | null>(null);
  const [, startTransition] = useTransition();

  const remaining = steps.filter((s) => !done.includes(s.id) && !passed.includes(s.id));
  const current = remaining[0];
  const position = steps.length - remaining.length + 1;

  if (!current) {
    if (!thanked) return lead ? <div className="text-sm">{lead}</div> : null;
    return (
      <div className="text-sm">
        {lead}
        <p role="status" className="text-ink-2 dark:text-snow-2">
          <strong className="block font-semibold text-ink dark:text-snow">Merci, c’est noté.</strong>
          {thanked === 'kudos'
            ? 'Votre vote compte pour le coureur du jour.'
            : 'Votre avis est publié sur la fiche du parcours.'}
        </p>
      </div>
    );
  }

  const { ride } = current;

  // Passes this question only, for good (the cookie keeps it passed on the next visits).
  const skip = (): void => {
    setPassed((p) => [...p, current.id]);
    startTransition(() => skipRideReviewAction(current.id));
  };

  const finish = (step: Step): void => {
    setDone((d) => [...d, step.id]);
    setThanked(step.kind);
  };

  return (
    <section aria-labelledby="avis-sortie-titre" className="text-sm">
      {lead}
      <div className="flex items-baseline justify-between gap-3">
        <p className={label}>Votre avis · sortie du {rideDayLabel(ride.isoDate)}</p>
        {steps.length > 1 && (
          <p
            className={`${label} shrink-0 tabular-nums`}
            aria-label={`Étape ${position} sur ${steps.length}`}
          >
            {position}/{steps.length}
          </p>
        )}
      </div>

      {current.kind === 'trace' ? (
        <TraceStep trace={current.trace} onSaved={() => finish(current)} />
      ) : (
        <>
          <h2
            id="avis-sortie-titre"
            className="mt-1.5 text-pretty font-semiwide text-base font-extrabold leading-tight text-ink dark:text-snow"
          >
            Qui a été le coureur du jour ?
          </h2>
          <div className="mt-3">
            <RideKudosForm
              key={current.id}
              eventId={ride.eventId}
              ballot={current.ballot}
              onSaved={() => finish(current)}
            />
          </div>
        </>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <button
          type="button"
          onClick={skip}
          className="-ml-1 min-h-11 px-1 text-[13px] font-semibold text-ink-3 underline-offset-4 transition-colors hover:text-ink hover:underline dark:text-snow-3 dark:hover:text-snow"
        >
          Pas cette fois
        </button>
        {current.kind === 'trace' && (
          <Link
            href={`/traces/${current.trace.traceId}`}
            className="group inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-brand-strong transition-colors hover:text-brand dark:text-brand-soft"
          >
            Voir la fiche du parcours
            <ArrowRightIcon
              className="size-4 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-1 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </Link>
        )}
      </div>
    </section>
  );
}

/** A trace step: "how was <trace>?" with its figures and the route-sheet review form. */
function TraceStep({
  trace,
  onSaved,
}: {
  trace: RideReviewTrace;
  onSaved: () => void;
}): React.ReactElement {
  const figures = traceFigures(trace.distanceKm, trace.elevationM);
  return (
    <>
      <h2
        id="avis-sortie-titre"
        className="mt-1.5 text-pretty font-semiwide text-base font-extrabold leading-tight text-ink dark:text-snow"
      >
        Comment était{' '}
        <Link
          href={`/traces/${trace.traceId}`}
          className="underline decoration-line-strong decoration-1 underline-offset-4 transition-colors hover:decoration-brand dark:decoration-night-line-strong"
        >
          {trace.name}
        </Link>{' '}
        ?
      </h2>
      {(trace.label || figures) && (
        <p className="mt-1 text-[13px] text-ink-3 tabular-nums dark:text-snow-3">
          {[trace.label, figures].filter(Boolean).join(' · ')}
        </p>
      )}

      <div className="mt-3">
        <TraceReviewForm
          // A new trace starts a fresh form.
          key={trace.traceId}
          traceId={trace.traceId}
          existing={null}
          compact
          revealOnRate
          ratingLabel="Votre note"
          onSaved={onSaved}
        />
      </div>
    </>
  );
}
