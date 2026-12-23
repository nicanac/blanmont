'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { StarIcon } from '@heroicons/react/24/outline';
import type { ClubAggregatedStatistics } from '@/app/lib/clubStatistics';
import type { Trace } from '@/app/types';
import AnimatedCounter from '../AnimatedCounter';
import { TracesDirectionChart, TracesDistanceChart } from '../StatsChartsVisualizations';
import { formatNumber } from '@/app/utils/format';

// Leaflet touches window on import: client-only.
const StatsTracesMap = dynamic(() => import('../StatsTracesMap'), {
  ssr: false,
  loading: () => (
    <div className="h-[420px] rounded-md border border-line bg-paper-2 dark:border-night-line dark:bg-night-3" />
  ),
});

interface TracesTabProps {
  stats: ClubAggregatedStatistics;
  traces: Trace[];
  hasTraceGeometry: boolean;
}

export default function TracesTab({
  stats,
  traces,
  hasTraceGeometry,
}: TracesTabProps): React.ReactElement {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
            Catalogue des Traces
          </p>
          <div className="mt-1 flex items-baseline gap-1.5 font-narrow tabular-nums">
            <AnimatedCounter
              value={stats.traces.totalTraces}
              className="text-3xl font-extrabold text-ink dark:text-snow tabular-nums"
            />
            <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 font-sans">
              parcours
            </span>
          </div>
          <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
            Tracés GPS balisés et archivés
          </p>
        </div>

        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
            Distance Totale Répertoire
          </p>
          <div className="mt-1 flex items-baseline gap-1.5 font-narrow tabular-nums">
            <AnimatedCounter
              value={stats.traces.totalCatalogKm}
              className="text-3xl font-extrabold text-ink dark:text-snow tabular-nums"
            />
            <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 font-sans">km</span>
          </div>
          <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
            Moyenne de {formatNumber(stats.traces.avgTraceDistance, 1)} km par parcours
          </p>
        </div>

        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
            Dénivelé Moyen
          </p>
          <div className="mt-1 flex items-baseline gap-1.5 font-narrow tabular-nums">
            <AnimatedCounter
              value={stats.traces.avgTraceElevation}
              className="text-3xl font-extrabold text-ink dark:text-snow tabular-nums"
            />
            <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 font-sans">
              m D+
            </span>
          </div>
          <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
            Ratio de {formatNumber(stats.traces.avgSlopeRatio, 1)} m D+ / km
          </p>
        </div>

        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
            Satisfaction Cyclos
          </p>
          <div className="mt-1 flex items-baseline gap-1.5 font-narrow tabular-nums">
            <div className="flex items-center gap-1.5">
              <StarIcon className="h-6 w-6 text-ambre fill-ambre shrink-0" />
              <span className="text-3xl font-extrabold text-ink dark:text-snow tabular-nums">
                {formatNumber(stats.traces.feedbackStats.averageRating, 1)}
              </span>
            </div>
            <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 font-sans">
              / 5
            </span>
          </div>
          <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
            Basé sur {stats.traces.feedbackStats.totalReviews} avis déposés
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <TracesDistanceChart tracesStats={stats.traces} />
        <TracesDirectionChart tracesStats={stats.traces} />
      </div>

      {hasTraceGeometry && (
        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
          <div className="border-b border-line dark:border-night-line pb-3 mb-4">
            <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
              Carte des Routes du Club
            </h3>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Tous les parcours superposés : plus le trait est foncé, plus la route revient dans le
              catalogue
            </p>
          </div>
          <StatsTracesMap traces={traces} />
        </div>
      )}

      <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
        <div className="border-b border-line dark:border-night-line pb-3 mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
              Top 5 des Tracés les Mieux Notés
            </h3>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Les parcours plébiscités par les adhérents du CC Saint-Martin Blanmont
            </p>
          </div>
          <span className="rounded-full bg-ambre/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-ambre font-narrow">
            Coups de Cœur
          </span>
        </div>

        {stats.traces.feedbackStats.topRatedTraces.length > 0 ? (
          <div className="divide-y divide-line dark:divide-night-line">
            {stats.traces.feedbackStats.topRatedTraces.map((t, idx) => (
              <div
                key={t.id}
                className="py-3 px-2 flex items-center justify-between text-xs hover:bg-paper-2/50 dark:hover:bg-night-3/50 transition-colors rounded-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-paper-2 dark:bg-night-3 border border-line dark:border-night-line font-narrow tabular-nums text-xs font-bold text-ink-2 dark:text-snow-2">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-ink dark:text-snow truncate">{t.name}</p>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3 dark:text-snow-3 font-narrow tabular-nums">
                      <span className="tabular-nums font-semibold">{formatNumber(t.distance, 1)} km</span>
                      {t.elevation ? (
                        <>
                          <span className="text-ink-3 dark:text-snow-3">•</span>
                          <span className="tabular-nums font-semibold">{t.elevation} m D+</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 font-narrow tabular-nums ml-4">
                  <div className="flex items-center justify-end gap-1">
                    <StarIcon className="h-3.5 w-3.5 text-ambre fill-ambre" />
                    <span className="font-extrabold text-ink dark:text-snow tabular-nums">
                      {t.rating}
                    </span>
                    <span className="text-legend text-ink-3 dark:text-snow-3 font-sans">/ 5</span>
                  </div>
                  <p className="text-legend text-ink-3 dark:text-snow-3 font-sans">
                    {t.reviewCount} avis
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-ink-3 dark:text-snow-3 italic">
            Aucun avis pour l&apos;instant sur les parcours.
          </div>
        )}
      </div>
    </div>
  );
}
