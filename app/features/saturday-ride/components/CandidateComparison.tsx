import React from 'react';
import { RouteThumb } from '@/app/components/carte/RouteThumb';
import { SegmentBar } from '@/app/components/carte/SegmentBar';
import { formatKm, formatMeters, formatNumber } from '@/app/utils/format';
import { parseDirection } from '@/app/utils/direction';
import { cn } from '@/app/utils/cn';
import type { Trace } from '@/app/types';
import type { SaturdayRideCandidateMeta } from '../lib/derived-ride';
import { candidateFacts, extremeOf, type CandidateShare } from '../lib/vote-compare';

/**
 * The candidates of one ride side by side, because choosing a route is a comparison:
 * the ride's votes as one share bar, then a table with each route's shape, distance,
 * climb, climb per km, direction and votes. The shortest, longest, flattest and hilliest
 * routes are named in words next to their figure.
 */
export default function CandidateComparison({
  rideLabel,
  traces,
  shares,
  total,
  candidateMeta,
  votedTraceId,
}: {
  rideLabel: string;
  traces: ReadonlyArray<Trace>;
  shares: ReadonlyArray<CandidateShare>;
  total: number;
  candidateMeta?: Readonly<Record<string, SaturdayRideCandidateMeta>>;
  votedTraceId?: string | null;
}): React.ReactElement | null {
  if (traces.length === 0) return null;
  const facts = candidateFacts(traces);
  const shortest = extremeOf(facts, (f) => f.distanceKm, 'min');
  const longest = extremeOf(facts, (f) => f.distanceKm, 'max');
  const flattest = extremeOf(facts, (f) => f.climbPerKm, 'min');
  const hilliest = extremeOf(facts, (f) => f.climbPerKm, 'max');
  const shareOf = (id: string): CandidateShare | undefined => shares.find((s) => s.traceId === id);
  const showDirection = facts.some((f) => f.direction);

  const tag = (text: string): React.ReactElement => (
    <span className="block font-narrow text-legend font-bold uppercase tracking-[0.06em] text-ink-3 dark:text-snow-3">
      {text}
    </span>
  );

  return (
    <section
      aria-label={`Comparer les parcours — ${rideLabel}`}
      className="mb-6 space-y-4 rounded-md border border-line bg-paper p-4 dark:border-night-line dark:bg-night-2"
    >
      <SegmentBar
        label="Votes"
        legend
        segments={facts.map((f) => ({
          key: f.traceId,
          label: f.name,
          value: shareOf(f.traceId)?.votes ?? 0,
          ink: shareOf(f.traceId)?.ink ?? 'ink-3',
        }))}
      />
      {total === 0 && (
        <p className="text-xs text-ink-3 dark:text-snow-3">Aucun vote pour l’instant : soyez le premier à choisir.</p>
      )}

      <div
        tabIndex={0}
        role="region"
        aria-label={`Tableau comparatif — ${rideLabel}`}
        className="overflow-x-auto rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <table className="w-full min-w-[32rem] text-left text-xs">
          <caption className="sr-only">Comparaison des parcours proposés</caption>
          <thead>
            <tr className="border-b border-line font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-3 dark:border-night-line dark:text-snow-3">
              <th scope="col" className="py-2 pr-3 font-bold">
                Parcours
              </th>
              <th scope="col" className="px-3 py-2 text-right font-bold">
                Distance
              </th>
              <th scope="col" className="px-3 py-2 text-right font-bold">
                D+
              </th>
              <th scope="col" className="px-3 py-2 text-right font-bold">
                m/km
              </th>
              {showDirection && (
                <th scope="col" className="px-3 py-2 font-bold">
                  Direction
                </th>
              )}
              <th scope="col" className="py-2 pl-3 text-right font-bold">
                Votes
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums text-ink dark:divide-night-line dark:text-snow">
            {facts.map((f) => {
              const share = shareOf(f.traceId);
              const meta = candidateMeta?.[f.traceId];
              const isVoted = votedTraceId === f.traceId;
              const km = formatKm(f.distanceKm);
              const dplus = formatMeters(f.elevationM);
              return (
                <tr
                  key={f.traceId}
                  className={cn(isVoted && 'bg-brand-tint/40 dark:bg-brand/10')}
                >
                  <th scope="row" className="py-2 pr-3 font-normal">
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded-xs border border-line bg-paper-2 dark:border-night-line dark:bg-night-3">
                        <RouteThumb polyline={f.polyline} name={f.name} width={120} height={90} decorative className="h-8 w-11" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semiwide text-sm font-bold">{f.name}</span>
                        {meta?.badgeLabel && meta.badgeLabel !== f.name && tag(meta.badgeLabel)}
                      </span>
                    </span>
                  </th>
                  <td className="px-3 py-2 text-right align-middle">
                    {km ? `${km} km` : '—'}
                    {f.traceId === shortest && tag('Le plus court')}
                    {f.traceId === longest && tag('Le plus long')}
                  </td>
                  <td className="px-3 py-2 text-right align-middle">{dplus ? `${dplus} m` : '—'}</td>
                  <td className="px-3 py-2 text-right align-middle">
                    {f.climbPerKm !== null ? formatNumber(f.climbPerKm, 1) : '—'}
                    {f.traceId === flattest && tag('Le plus plat')}
                    {f.traceId === hilliest && tag('Le plus vallonné')}
                  </td>
                  {showDirection && (
                    <td className="px-3 py-2 align-middle">
                      {f.direction ? (parseDirection(f.direction)?.label ?? f.direction) : '—'}
                    </td>
                  )}
                  <td className={cn('py-2 pl-3 text-right align-middle font-bold')}>
                    {share && total > 0 ? `${share.votes} · ${share.percent} %` : '0'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
