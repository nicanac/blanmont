'use client';

import React, { useMemo } from 'react';
import { Bar, Doughnut } from 'react-chartjs-2';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { mergeGroupStats } from '@/app/lib/groupLabels';
import { axisStyle, INK_BG_CLASS, inkColor, tooltipStyle } from '@/app/lib/inks';
import type {
  DemocracyStats,
  GroupDynamicsStats,
  TracesCatalogStats,
} from '@/app/lib/clubStatistics';
import { CompassRose } from '../StatsVisuals';
import { chartSummary, getGroupInk, resolveGroupInks } from './chart-helpers';

export function RidesHistogramChart({
  ridesBuckets,
}: {
  ridesBuckets: Array<{ label: string; count: number }>;
}): React.ReactElement {
  const data = {
    labels: ridesBuckets.map((b) => b.label),
    datasets: [
      {
        label: 'Membres',
        data: ridesBuckets.map((b) => b.count),
        backgroundColor: inkColor('vert'),
        hoverBackgroundColor: inkColor('vert-strong'),
        borderRadius: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { ...tooltipStyle(), padding: 10 },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: axisStyle().grid },
        ticks: { color: axisStyle().tick, font: { family: 'Archivo', size: 12 }, stepSize: 1 },
      },
      x: {
        grid: { display: false },
        ticks: { color: axisStyle().tick, font: { family: 'Archivo', size: 12 } },
      },
    },
  };

  return (
    <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
      <div className="border-b border-line dark:border-night-line pb-3 mb-4">
        <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
          Distribution de l&apos;Assiduité
        </h3>
        <p className="text-xs text-ink-3 dark:text-snow-3">
          Répartition des cyclos selon leur volume de sorties validées
        </p>
      </div>
      <div className="h-64 w-full">
        <Bar
          data={data}
          options={options}
          aria-label={chartSummary('Répartition des membres par nombre de sorties', data)}
        />
      </div>
      <div className="mt-3 flex items-center justify-center gap-2 text-xs text-ink-3 dark:text-snow-3 font-narrow tabular-nums">
        <span className="h-2.5 w-2.5 rounded-xs bg-vert" />
        <span>Nombre de cyclistes par tranche de carrés</span>
      </div>
    </div>
  );
}

export function GroupCompositionChart({
  groupDynamics,
}: {
  groupDynamics: GroupDynamicsStats;
}): React.ReactElement {
  const { label: groupLabel, settings } = useGroupLabels();
  const groupStats = useMemo(
    () => mergeGroupStats(groupDynamics.groupStats, settings),
    [groupDynamics.groupStats, settings]
  );
  const groupInkMap = useMemo(() => resolveGroupInks(groupStats), [groupStats]);

  const data = {
    labels: groupStats.map((g) => groupLabel(g.group)),
    datasets: [
      {
        data: groupStats.map((g) => g.totalAttendances),
        backgroundColor: groupStats.map((g) =>
          inkColor(groupInkMap.get(g.group) ?? getGroupInk(g.group))
        ),
        hoverOffset: 6,
        borderWidth: 2,
        borderColor: inkColor('paper'),
      },
    ],
  };

  const total = groupStats.reduce((sum, g) => sum + g.totalAttendances, 0);

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '72%',
    plugins: {
      legend: { display: false },
      tooltip: {
        ...tooltipStyle(),
        padding: 10,
        callbacks: {
          label: (context: { label?: string; parsed?: number }) => {
            const count = context.parsed || 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return ` ${context.label}: ${count} présences (${pct}%)`;
          },
        },
      },
    },
  };

  return (
    <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
      <div className="border-b border-line dark:border-night-line pb-3 mb-4">
        <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
          Répartition de l&apos;Affluence par Groupe
        </h3>
        <p className="text-xs text-ink-3 dark:text-snow-3">
          Part de chaque peloton d&apos;allure dans le volume total de sorties
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-6 py-2">
        <div className="relative flex h-52 items-center justify-center">
          <div className="h-full w-full max-w-[200px]">
            <Doughnut
              data={data}
              options={options}
              aria-label={chartSummary('Répartition de l’affluence par groupe', data)}
            />
          </div>
          <div className="pointer-events-none absolute flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-extrabold text-ink dark:text-snow tabular-nums font-narrow">
              {total}
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Présences
            </span>
          </div>
        </div>

        <div className="space-y-1.5 min-w-0">
          {groupStats.map((g) => (
            <div
              key={g.group}
              className="flex items-center justify-between gap-3 rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-3/60 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${INK_BG_CLASS[groupInkMap.get(g.group) ?? getGroupInk(g.group)]}`}
                />
                <span className="font-bold text-ink dark:text-snow truncate" title={g.group}>
                  {groupLabel(g.group)}
                </span>
              </div>
              <div className="text-right shrink-0 font-narrow tabular-nums whitespace-nowrap">
                <span className="font-extrabold text-ink dark:text-snow tabular-nums">
                  {g.totalAttendances}
                </span>{' '}
                <span className="text-legend text-ink-3 dark:text-snow-3 font-sans">
                  ({g.percentOfTotal}%)
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TracesDistanceChart({
  tracesStats,
}: {
  tracesStats: TracesCatalogStats;
}): React.ReactElement {
  const data = {
    labels: tracesStats.distanceBuckets.map((b) => b.label),
    datasets: [
      {
        label: 'Parcours',
        data: tracesStats.distanceBuckets.map((b) => b.count),
        backgroundColor: inkColor('hydro'),
        borderRadius: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { ...tooltipStyle(), padding: 10 },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: axisStyle().grid },
        ticks: { color: axisStyle().tick, font: { family: 'Archivo', size: 12 }, stepSize: 1 },
      },
      x: {
        grid: { display: false },
        ticks: { color: axisStyle().tick, font: { family: 'Archivo', size: 12 } },
      },
    },
  };

  return (
    <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
      <div className="border-b border-line dark:border-night-line pb-3 mb-4">
        <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
          Profils Kilométriques du Catalogue
        </h3>
        <p className="text-xs text-ink-3 dark:text-snow-3">
          Distribution des {tracesStats.totalTraces} traces selon leur distance
        </p>
      </div>
      <div className="h-64 w-full">
        <Bar
          data={data}
          options={options}
          aria-label={chartSummary('Parcours par distance', data)}
        />
      </div>
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-line dark:border-night-line text-xs">
        {tracesStats.distanceBuckets.map((b) => (
          <div
            key={b.label}
            className="flex flex-col rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/50 p-2 text-center"
          >
            <span className="font-extrabold text-ink dark:text-snow font-narrow tabular-nums">
              {b.label}
            </span>
            <span className="text-legend text-ink-3 dark:text-snow-3 mt-0.5 font-sans leading-tight">
              {b.description}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TracesDirectionChart({
  tracesStats,
}: {
  tracesStats: TracesCatalogStats;
}): React.ReactElement {
  return (
    <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
      <div className="border-b border-line dark:border-night-line pb-3 mb-4">
        <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
          Orientation &amp; Terroirs Explorés
        </h3>
        <p className="text-xs text-ink-3 dark:text-snow-3">
          Rose des directions des {tracesStats.totalTraces} parcours du club, au départ de Blanmont
        </p>
      </div>
      <CompassRose distribution={tracesStats.directionDistribution} />
    </div>
  );
}

export function DemocracyPopularChart({
  democracy,
}: {
  democracy: DemocracyStats;
}): React.ReactElement {
  const popular = democracy.popularTraces.slice(0, 5);

  const data = {
    labels: popular.map((p) => p.traceName),
    datasets: [
      {
        label: 'Suffrages reçus',
        data: popular.map((p) => p.voteCount),
        backgroundColor: inkColor('vert'),
        borderRadius: 4,
        maxBarThickness: 24,
      },
    ],
  };

  const options = {
    indexAxis: 'y' as const,
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { ...tooltipStyle(), padding: 10 },
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: axisStyle().grid },
        ticks: { color: axisStyle().tick, font: { family: 'Archivo', size: 12 }, stepSize: 1 },
      },
      y: {
        grid: { display: false },
        ticks: {
          color: axisStyle().tick,
          font: { family: 'Archivo', size: 12, weight: 'bold' as const },
        },
      },
    },
  };

  return (
    <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
      <div className="border-b border-line dark:border-night-line pb-3 mb-4">
        <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
          Tracés Plébiscités par le Club
        </h3>
        <p className="text-xs text-ink-3 dark:text-snow-3">
          Parcours ayant recueilli le plus de votes lors des sorties du samedi
        </p>
      </div>

      {popular.length > 0 ? (
        <div className="h-60 w-full">
          <Bar
            data={data}
            options={options}
            aria-label={chartSummary('Tracés les plus plébiscités', data)}
          />
        </div>
      ) : (
        <div className="flex h-48 items-center justify-center text-xs text-ink-3 dark:text-snow-3">
          Aucun vote enregistré pour cette saison
        </div>
      )}
    </div>
  );
}
