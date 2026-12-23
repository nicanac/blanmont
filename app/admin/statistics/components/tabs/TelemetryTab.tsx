'use client';

import React from 'react';
import { FireIcon } from '@heroicons/react/24/outline';
import type { ClubAggregatedStatistics, MonthlyTimelinePoint } from '@/app/lib/clubStatistics';
import { formatLooseDate, formatNumber } from '@/app/utils/format';
import AnimatedCounter from '../AnimatedCounter';
import {
  DeltaChip,
  RideCalendar,
  Sparkline,
  monthlySeries,
  seasonDelta,
  type MonthlyMeasure,
} from '../StatsVisuals';
import {
  TelemetryTimelineChart,
  type TimelineComparison,
} from '../StatsChartsVisualizations';

const ROW_MEASURE: Record<string, MonthlyMeasure> = {
  'Kilomètres-peloton': 'pelotonKm',
  'Dénivelé positif cumulé': 'pelotonElevation',
  'Sorties tenues': 'eventCount',
};

interface TelemetryTabProps {
  stats: ClubAggregatedStatistics;
  selectedYear: string;
  previousYear: number;
  previousMonthly: MonthlyTimelinePoint[];
  lastComparableMonth: number;
  compareYear: string;
  onCompareYearChange: (year: string) => void;
  comparison?: TimelineComparison;
}

export default function TelemetryTab({
  stats,
  selectedYear,
  previousYear,
  previousMonthly,
  lastComparableMonth,
  compareYear,
  onCompareYearChange,
  comparison,
}: TelemetryTabProps): React.ReactElement {
  return (
    <div className="space-y-6">
      <dl
        id="stats-cards-section"
        className="divide-y divide-line dark:divide-night-line rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2"
      >
        {[
          {
            term: 'Kilomètres-peloton',
            figure: (
              <>
                <AnimatedCounter value={stats.telemetry.totalPelotonKm} className="tabular-nums" />{' '}
                km
              </>
            ),
            note: <>Soit {formatNumber(stats.telemetry.earthLapsEquivalent, 2)} × le tour de la Terre</>,
          },
          {
            term: 'Dénivelé positif cumulé',
            figure: (
              <>
                <AnimatedCounter
                  value={stats.telemetry.totalPelotonElevation}
                  className="tabular-nums"
                />{' '}
                m D+
              </>
            ),
            note: (
              <>
                Équivaut à {formatNumber(stats.telemetry.everestEquivalent, 1)} × l&apos;Everest
              </>
            ),
          },
          {
            term: 'Sorties tenues',
            figure: (
              <AnimatedCounter
                value={stats.telemetry.officialRidesCount}
                className="tabular-nums"
              />
            ),
            note: (
              <>
                {stats.telemetry.totalAttendances.toLocaleString('fr-BE')} présences cumulées, en
                moyenne {formatNumber(stats.telemetry.avgPelotonSize, 1)} cyclos par sortie
              </>
            ),
          },
          {
            term: 'Membres actifs',
            figure: (
              <>
                <AnimatedCounter
                  value={stats.carreVert.activeMembers}
                  className="tabular-nums"
                />{' '}
                / {stats.carreVert.totalMembers}
              </>
            ),
            note: (
              <>
                {stats.carreVert.activityRate} % du club, en moyenne{' '}
                {formatNumber(stats.carreVert.averageRidesPerActive, 1)} sorties par actif
              </>
            ),
          },
        ].map((row) => {
          const measure = ROW_MEASURE[row.term];
          return (
            <div
              key={row.term}
              className="grid gap-x-6 gap-y-0.5 px-5 py-3 sm:grid-cols-[14rem_10rem_1fr_auto] sm:items-center"
            >
              <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                {row.term}
              </dt>
              <dd className="font-semiwide text-xl font-extrabold tabular-nums text-ink dark:text-snow">
                {row.figure}
              </dd>
              <dd className="text-xs text-ink-3 dark:text-snow-3">{row.note}</dd>
              <dd className="flex items-center gap-3 sm:justify-end">
                {measure && (
                  <>
                    <Sparkline
                      values={monthlySeries(stats.monthlyData, measure, lastComparableMonth)}
                      label={`${row.term} mois par mois`}
                      className="text-vert"
                    />
                    <DeltaChip
                      delta={seasonDelta(
                        stats.monthlyData,
                        previousMonthly,
                        measure,
                        lastComparableMonth
                      )}
                      previousYear={previousYear}
                    />
                  </>
                )}
              </dd>
            </div>
          );
        })}
      </dl>

      <div id="stats-charts-section" className="grid gap-6 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <TelemetryTimelineChart
            selectedYear={selectedYear}
            weeklyDistribution={stats.weeklyDistribution}
            monthlyData={stats.monthlyData}
            telemetryStats={stats.telemetry}
            compareYears={stats.availableYears}
            compareYear={compareYear}
            onCompareYearChange={onCompareYearChange}
            comparison={comparison}
          />
        </div>

        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6 lg:col-span-2">
          <div className="border-b border-line dark:border-night-line pb-3 mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
                Intensité Mensuelle du Peloton
              </h3>
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Chaque sortie de la saison, avec le total de présences du mois
              </p>
            </div>
            <span className="text-xs font-bold text-ink-3 dark:text-snow-3 uppercase tracking-wider font-narrow">
              12 Mois
            </span>
          </div>

          <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3 dark:text-snow-3">
            <span>
              Une case par sortie, plus l&apos;encre est foncée plus le peloton est fourni :
            </span>
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="h-2.5 w-3 rounded-xs bg-vert opacity-30" />
              <span className="h-2.5 w-3 rounded-xs bg-vert opacity-50" />
              <span className="h-2.5 w-3 rounded-xs bg-vert opacity-75" />
              <span className="h-2.5 w-3 rounded-xs bg-vert" />
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className="h-2.5 w-3 rounded-xs bg-line dark:bg-night-line"
                aria-hidden="true"
              />
              aucune sortie
            </span>
          </p>

          <RideCalendar rides={stats.weeklyDistribution} />
        </div>
      </div>

      <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
        <div className="border-b border-line dark:border-night-line pb-3 mb-4 flex items-center gap-2">
          <FireIcon className="h-5 w-5 text-brand" />
          <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
            Faits Marquants &amp; Records de la Saison {selectedYear}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 relative overflow-hidden">
            <span className="absolute top-0 left-0 right-0 h-0.5 bg-brand" />
            <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Record d&apos;Affluence
            </p>
            <p className="mt-1 text-xl font-extrabold text-ink dark:text-snow font-narrow tabular-nums">
              {stats.telemetry.biggestPelotonEvent
                ? `${stats.telemetry.biggestPelotonEvent.count} cyclistes`
                : '-'}
            </p>
            <p className="mt-1.5 text-xs text-ink-3 dark:text-snow-3 font-sans truncate">
              {stats.telemetry.biggestPelotonEvent
                ? `${formatLooseDate(stats.telemetry.biggestPelotonEvent.date)} (${stats.telemetry.biggestPelotonEvent.location})`
                : 'Aucun record'}
            </p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 relative overflow-hidden">
            <span className="absolute top-0 left-0 right-0 h-0.5 bg-hydro" />
            <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Sortie la Plus Longue
            </p>
            <p className="mt-1 text-xl font-extrabold text-ink dark:text-snow font-narrow tabular-nums">
              {stats.telemetry.longestRideEvent
                ? `${formatNumber(stats.telemetry.longestRideEvent.distance, 1)} km`
                : '-'}
            </p>
            <p className="mt-1.5 text-xs text-ink-3 dark:text-snow-3 font-sans truncate">
              {stats.telemetry.longestRideEvent
                ? `${formatLooseDate(stats.telemetry.longestRideEvent.date)} (${stats.telemetry.longestRideEvent.location})`
                : 'Aucune donnée'}
            </p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 relative overflow-hidden">
            <span className="absolute top-0 left-0 right-0 h-0.5 bg-bistre" />
            <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Sortie la Plus Exigeante
            </p>
            <p className="mt-1 text-xl font-extrabold text-ink dark:text-snow font-narrow tabular-nums">
              {stats.telemetry.toughestRideEvent
                ? `${stats.telemetry.toughestRideEvent.elevation} m D+`
                : '-'}
            </p>
            <p className="mt-1.5 text-xs text-ink-3 dark:text-snow-3 font-sans truncate">
              {stats.telemetry.toughestRideEvent
                ? `${formatLooseDate(stats.telemetry.toughestRideEvent.date)} (${stats.telemetry.toughestRideEvent.location})`
                : 'Aucune donnée'}
            </p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 relative overflow-hidden">
            <span className="absolute top-0 left-0 right-0 h-0.5 bg-vert" />
            <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Mois le Plus Actif
            </p>
            <p className="mt-1 text-xl font-extrabold text-ink dark:text-snow font-narrow tabular-nums">
              {stats.telemetry.mostActiveMonth?.monthName || '-'}
            </p>
            <p className="mt-1.5 text-xs text-ink-3 dark:text-snow-3 font-sans truncate">
              {stats.telemetry.mostActiveMonth
                ? `${stats.telemetry.mostActiveMonth.totalAttendance} présences (${stats.telemetry.mostActiveMonth.ridesCount} sorties)`
                : 'Aucune donnée'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
