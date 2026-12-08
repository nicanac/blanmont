'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircleIcon, ArrowRightIcon } from '@heroicons/react/20/solid';
import { toast } from 'sonner';
import { useAuth } from '@/app/context/AuthContext';
import { submitVoteAction } from '@/app/actions';
import TraceCard from '@/app/features/traces/components/TraceCard';
import Badge from '@/app/components/ui/Badge';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import GpxLink from '@/app/components/ui/GpxLink';
import { loginUrlFor } from '@/app/lib/auth/safe-redirect';
import { formatKm, formatRideDay, pluralize } from '@/app/utils/format';
import { cn } from '@/app/utils/cn';
import type { SaturdayRide, Trace, Vote } from '@/app/types';
import type { SaturdayRideCandidateMeta } from '../lib/derived-ride';
import { candidateShares } from '../lib/vote-compare';
import CandidateComparison from './CandidateComparison';
import CandidateShareBar from './CandidateShareBar';

export interface SaturdayRideSessionProps {
  ride: SaturdayRide;
  traces: Trace[];
  votes: Vote[];
  candidateMeta?: Readonly<Record<string, SaturdayRideCandidateMeta>>;
  /** Redirect target after signing in (e.g. '/saturday-ride' or '/sondage'). */
  returnPath: string;
  /** Heading level for the ride header (2 when under SheetHeader/section, 3 when nested). */
  headingLevel?: 2 | 3;
  /** Show a quiet link to /saturday-ride when embedded inside /sondage. */
  showDedicatedLink?: boolean;
}

const SURFACE_LABELS: Record<string, string> = {
  Road: 'Route',
  Gravel: 'Gravel',
  MTB: 'VTT',
  Mixed: 'Mixte',
  Path: 'Chemin',
};

function formatRideHeading(dateStr: string): string {
  const formatted = formatRideDay(dateStr);
  if (formatted) return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  return `Samedi ${dateStr}`;
}

/**
 * Interactive route voting session for one Saturday ride.
 * Shared between `/saturday-ride` and the embedded section at the end of `/sondage`.
 * Guests see the comparison table and anonymous vote tallies in read-only mode.
 */
export default function SaturdayRideSession({
  ride,
  traces,
  votes,
  candidateMeta,
  returnPath,
  headingLevel = 2,
  showDedicatedLink = false,
}: SaturdayRideSessionProps): React.ReactElement {
  const { user, isAuthenticated } = useAuth();
  const [isVoting, setIsVoting] = useState(false);
  const [optimisticVote, setOptimisticVote] = useState<{ traceId: string; memberId: string } | null>(
    null
  );
  const [liveStatus, setLiveStatus] = useState('');

  const signedInMemberId = isAuthenticated && user?.id ? user.id : null;
  const rideVotes = votes.filter((v) => v.rideId === ride.id);

  let currentMemberVote = signedInMemberId
    ? rideVotes.find((v) => v.memberId === signedInMemberId)
    : undefined;

  if (optimisticVote && signedInMemberId && optimisticVote.memberId === signedInMemberId) {
    currentMemberVote = {
      id: 'optimistic',
      rideId: ride.id,
      memberId: signedInMemberId,
      traceId: optimisticVote.traceId,
    };
  }

  const voteCounts = rideVotes.reduce(
    (acc, vote) => {
      if (optimisticVote && signedInMemberId && vote.memberId === signedInMemberId) return acc;
      acc[vote.traceId] = (acc[vote.traceId] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  if (optimisticVote) {
    voteCounts[optimisticVote.traceId] = (voteCounts[optimisticVote.traceId] || 0) + 1;
  }

  const candidates = ride.candidateTraceIds
    .map((id) => traces.find((t) => t.id === id))
    .filter((t): t is Trace => Boolean(t));

  const { total: totalVotes, shares } = candidateShares(
    candidates.map((t) => t.id),
    voteCounts
  );

  const rideHeading = formatRideHeading(ride.date);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const CardHeading = headingLevel === 2 ? 'h3' : 'h4';

  const handleVote = async (trace: Trace): Promise<void> => {
    if (!signedInMemberId || isVoting) return;

    const previousOptimistic = optimisticVote;
    setOptimisticVote({ traceId: trace.id, memberId: signedInMemberId });
    setIsVoting(true);

    try {
      await submitVoteAction(ride.id, signedInMemberId, trace.id);
      const confirmation = `Votre vote pour « ${trace.name} » a été enregistré.`;
      setLiveStatus(confirmation);
      toast.success('Votre vote a été enregistré.');
    } catch (error) {
      console.error(error);
      setOptimisticVote(previousOptimistic);
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Impossible de soumettre le vote. Veuillez réessayer.';
      setLiveStatus(message);
      toast.error(message);
    } finally {
      setIsVoting(false);
    }
  };

  // Asymmetric 12-column sheet split when 1 mapped route sits beside 1 text-only alternative.
  const isAsymmetricPair =
    candidates.length === 2 &&
    candidates.some((c) => !candidateMeta?.[c.id]?.isSynthetic) &&
    candidates.some((c) => Boolean(candidateMeta?.[c.id]?.isSynthetic));

  const gridClass = isAsymmetricPair
    ? 'grid grid-cols-1 gap-6 lg:grid-cols-12'
    : candidates.length === 2
      ? 'grid grid-cols-1 gap-6 md:grid-cols-2'
      : 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="space-y-6">
      <p role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </p>

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-b border-line pb-4 dark:border-night-line">
        <div className="flex flex-wrap items-center gap-3">
          <Heading className="font-semiwide text-xl font-extrabold uppercase tracking-tight text-balance text-ink sm:text-2xl dark:text-snow">
            Vote du parcours · {rideHeading}
          </Heading>
          <Badge variant="success" size="sm">
            Vote ouvert
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] tabular-nums text-ink-3 dark:text-snow-3">
            {totalVotes === 0 ? 'Aucun vote' : pluralize(totalVotes, 'vote')}
          </span>
          {showDedicatedLink && (
            <Link
              href="/saturday-ride"
              className="inline-flex min-h-[44px] items-center gap-1 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-2 underline decoration-ink/30 underline-offset-4 transition-colors hover:text-brand-strong hover:decoration-brand dark:text-snow-2 dark:decoration-snow/30 dark:hover:text-brand-soft"
            >
              <span>Ouvrir la feuille dédiée</span>
              <ArrowRightIcon className="size-3.5 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <CandidateComparison
        rideLabel={rideHeading}
        traces={candidates}
        shares={shares}
        total={totalVotes}
        candidateMeta={candidateMeta}
        votedTraceId={currentMemberVote?.traceId ?? null}
      />

      {!signedInMemberId && (
        <div className="flex flex-col justify-between gap-4 rounded-md border border-line bg-paper-2 p-4 sm:flex-row sm:items-center dark:border-night-line dark:bg-night-3">
          <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">
            Connectez-vous avec votre compte membre pour voter entre les parcours proposés.
          </p>
          <Link
            href={loginUrlFor(returnPath)}
            className={cn(buttonVariants({ variant: 'default', size: 'sm' }), 'shrink-0')}
          >
            Se connecter pour voter
          </Link>
        </div>
      )}

      <div className={gridClass}>
        {candidates.map((trace) => {
          const meta = candidateMeta?.[trace.id];
          const isVoted = currentMemberVote?.traceId === trace.id;
          const share = shares.find((sh) => sh.traceId === trace.id);
          const colSpanClass = isAsymmetricPair
            ? meta?.isSynthetic
              ? 'lg:col-span-5'
              : 'lg:col-span-7'
            : undefined;
          const voteContextId = `vote-context-${ride.id}-${trace.id}`;
          const gpxHref =
            !meta?.isSynthetic && (trace.gpxUrl || trace.polyline)
              ? `/api/traces/${trace.id}/gpx`
              : signedInMemberId && meta?.memberOnlyGpxUrl
                ? meta.memberOnlyGpxUrl
                : null;

          const voteActionBlock = signedInMemberId ? (
            <>
              <span id={voteContextId} className="sr-only">
                Parcours : {trace.name}
              </span>
              <Button
                type="button"
                variant={isVoted ? 'ghost' : 'outline'}
                disabled={isVoting || isVoted}
                aria-describedby={voteContextId}
                onClick={() => void handleVote(trace)}
                className={cn(
                  'w-full',
                  isVoted
                    ? 'border border-vert/30 bg-vert-tint text-vert-strong opacity-100 disabled:opacity-100 dark:border-vert-vif/30 dark:bg-vert/15 dark:text-vert-vif'
                    : 'hover:border-brand hover:bg-brand hover:text-white dark:hover:border-brand dark:hover:bg-brand dark:hover:text-white'
                )}
              >
                {isVoted ? (
                  // The vote is stamped on the sheet; still for reduced motion.
                  <span className="stamp-in inline-flex items-center gap-1.5 motion-reduce:animate-none">
                    <CheckCircleIcon className="h-4 w-4" aria-hidden="true" /> Voté
                  </span>
                ) : (
                  'Voter'
                )}
              </Button>
            </>
          ) : null;

          if (meta?.isSynthetic) {
            const distanceKm = formatKm(trace.distance);
            const surfaceLabel = SURFACE_LABELS[trace.surface] ?? trace.surface;
            return (
              <div key={trace.id} className={colSpanClass}>
                <article
                  className={cn(
                    'flex h-full flex-col overflow-hidden rounded-md border bg-white transition-colors duration-150 dark:bg-night-2',
                    isVoted
                      ? 'border-brand ring-1 ring-brand dark:border-brand-soft dark:ring-brand-soft'
                      : 'border-line hover:border-line-strong dark:border-night-line dark:hover:border-snow-3',
                    isVoting && !isVoted && 'opacity-60'
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper-2 px-4 py-3 dark:border-night-line dark:bg-night-3">
                    <Badge variant="paper" size="sm">
                      {meta.badgeLabel || 'Alternative'}
                    </Badge>
                    {isVoted && (
                      <Badge variant="brand-solid" size="sm" icon={CheckCircleIcon}>
                        Votre vote
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <CardHeading className="font-semiwide text-base font-extrabold leading-snug text-ink dark:text-snow">
                      {trace.name}
                    </CardHeading>
                    {trace.description && (
                      <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-ink-2 dark:text-snow-2">
                        {trace.description}
                      </p>
                    )}
                    <div className="min-h-4 flex-1" aria-hidden="true" />
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-ink pt-3 dark:border-snow-3">
                      <div className="min-w-0">
                        <dt className="font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                          Distance
                        </dt>
                        <dd className="mt-0.5 font-narrow text-xl font-extrabold leading-none tabular-nums text-ink dark:text-snow">
                          {distanceKm ? (
                            <>
                              {distanceKm}
                              <span className="ml-1 text-xs font-semibold text-ink-3 dark:text-snow-3">
                                km
                              </span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true" className="text-ink-3 dark:text-snow-3">
                                —
                              </span>
                              <span className="sr-only">non renseigné</span>
                            </>
                          )}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                          Terrain
                        </dt>
                        <dd className="mt-0.5 font-narrow text-xl font-extrabold leading-none text-bistre-ink dark:text-bistre-soft">
                          {surfaceLabel}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="relative z-10 flex flex-col gap-3 border-t border-line bg-paper-2 px-4 py-4 dark:border-night-line dark:bg-night-3">
                    {share && (
                      <CandidateShareBar
                        name={trace.name}
                        votes={share.votes}
                        total={totalVotes}
                        percent={share.percent}
                        ink={share.ink}
                      />
                    )}
                    {gpxHref && (
                      <GpxLink href={gpxHref} download compact size="sm" className="w-full" />
                    )}
                    {voteActionBlock}
                  </div>
                </article>
              </div>
            );
          }

          return (
            <div key={trace.id} className={colSpanClass}>
              <TraceCard
                trace={trace}
                className={cn(
                  'h-full',
                  isVoted &&
                    'border-brand ring-1 ring-brand dark:border-brand-soft dark:ring-brand-soft',
                  isVoting && !isVoted && 'opacity-60'
                )}
                imageOverlay={
                  isVoted ? (
                    <div className="absolute right-2.5 top-2.5">
                      <Badge variant="brand-solid" size="sm" icon={CheckCircleIcon}>
                        Votre vote
                      </Badge>
                    </div>
                  ) : meta?.badgeLabel ? (
                    <div className="absolute right-2.5 top-2.5">
                      <Badge variant="paper" size="sm">
                        {meta.badgeLabel}
                      </Badge>
                    </div>
                  ) : null
                }
                footer={
                  <div className="relative z-10 flex flex-col gap-3 border-t border-line bg-paper-2 px-4 py-4 dark:border-night-line dark:bg-night-3">
                    {share && (
                      <CandidateShareBar
                        name={trace.name}
                        votes={share.votes}
                        total={totalVotes}
                        percent={share.percent}
                        ink={share.ink}
                      />
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/traces/${trace.id}`}
                        className={cn(
                          buttonVariants({ variant: 'ghost', size: 'sm' }),
                          'flex-1 border border-line bg-white hover:bg-paper dark:border-night-line dark:bg-night-2 dark:hover:bg-night'
                        )}
                      >
                        <span>
                          Détails
                          <span className="sr-only"> de {trace.name}</span>
                        </span>
                        <ArrowRightIcon className="size-3.5 shrink-0" aria-hidden="true" />
                      </Link>
                      {gpxHref && (
                        <GpxLink href={gpxHref} download compact size="sm" className="flex-1" />
                      )}
                    </div>
                    {voteActionBlock}
                  </div>
                }
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
