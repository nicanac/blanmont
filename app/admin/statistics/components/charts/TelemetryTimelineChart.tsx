'use client';

import React, { useMemo, useState } from 'react';
import type { ChartData, ChartDataset, TooltipItem } from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { axisStyle, inkColor, tooltipStyle, type ChartInk } from '@/app/lib/inks';
import { formatLooseDate, formatNumber } from '@/app/utils/format';
import { Select } from '@/app/components/ui/Select';
import {
  alignTimelinesByDay,
  cumulativeSeries,
  seasonSeries,
  summarizeTimeline,
} from '@/app/lib/timelineCompare';
import type { MonthlyTimelinePoint, WeeklyTimelinePoint } from '@/app/lib/clubStatistics';
import {
  chartSummary,
  formatFullDateFr,
  formatShortDateFr,
  MONTHS_FULL_FR,
} from './chart-helpers';

const CHART_SERIES_LABEL = {
  sortie: 'Cyclistes par sortie',
  mois: 'Présences mensuelles',
  km: 'Kilomètres-peloton par sortie',
  cumul: 'Cumul des présences',
} as const;

interface TelemetryTotals {
  totalPelotonKm: number;
  totalPelotonElevation: number;
  totalAttendances: number;
  officialRidesCount: number;
  avgPelotonSize: number;
  biggestPelotonEvent: {
    date: string;
    location: string;
    count: number;
    distance: number;
  } | null;
}

/** The season drawn over the selected one, computed like the selected season. */
export interface TimelineComparison {
  weeklyDistribution: WeeklyTimelinePoint[];
  monthlyData: MonthlyTimelinePoint[];
  telemetryStats?: TelemetryTotals;
}

interface TelemetryTimelineChartProps {
  selectedYear: string;
  weeklyDistribution: WeeklyTimelinePoint[];
  monthlyData: MonthlyTimelinePoint[];
  telemetryStats?: TelemetryTotals;
  compareYears?: string[];
  compareYear?: string;
  onCompareYearChange?: (year: string) => void;
  comparison?: TimelineComparison;
}

const GHOST_ALPHA = 0.4;

function dayMonthFull(key: string): string {
  const [month, day] = key.split('-').map(Number);
  if (!month || !day || !MONTHS_FULL_FR[month - 1]) return key;
  return `${day} ${MONTHS_FULL_FR[month - 1].toLowerCase()}`;
}

function KpiFigure({
  term,
  value,
  unit,
  compareYear,
  compareValue,
}: {
  term: string;
  value: React.ReactNode;
  unit: React.ReactNode;
  compareYear?: string;
  compareValue?: React.ReactNode;
}): React.ReactElement {
  return (
    <div>
      <span className="font-narrow uppercase tracking-wider font-bold text-ink-3 dark:text-snow-3 text-micro">
        {term}
      </span>
      <p className="font-extrabold text-ink dark:text-snow text-sm tabular-nums font-narrow">
        {value}{' '}
        <span className="text-legend font-normal text-ink-3 dark:text-snow-3 font-sans">{unit}</span>
      </p>
      {compareYear && compareValue !== undefined && (
        <p className="text-legend text-ink-3 dark:text-snow-3 tabular-nums">
          <span className="font-narrow font-bold">{compareYear}</span> : {compareValue}
        </p>
      )}
    </div>
  );
}

export function TelemetryTimelineChart({
  selectedYear,
  weeklyDistribution,
  monthlyData,
  telemetryStats,
  compareYears,
  compareYear = '',
  onCompareYearChange,
  comparison,
}: TelemetryTimelineChartProps): React.ReactElement {
  const [mode, setMode] = useState<'sortie' | 'mois' | 'cumul' | 'km'>('sortie');
  const [showTrend, setShowTrend] = useState<boolean>(true);

  const comparing = Boolean(compareYear && comparison && compareYear !== selectedYear);
  const compareWeekly = comparing ? comparison?.weeklyDistribution : undefined;
  const compareMonthly = useMemo(
    () => (comparing ? (comparison?.monthlyData ?? []) : []),
    [comparing, comparison]
  );

  const rows = useMemo(
    () => alignTimelinesByDay(weeklyDistribution, compareWeekly),
    [weeklyDistribution, compareWeekly]
  );

  const maxRideCount = useMemo(
    () => Math.max(...weeklyDistribution.map((w) => w.count), 0),
    [weeklyDistribution]
  );

  const summary = useMemo(
    () => summarizeTimeline(weeklyDistribution, telemetryStats),
    [weeklyDistribution, telemetryStats]
  );
  const compareSummary = useMemo(
    () =>
      comparing && comparison
        ? summarizeTimeline(comparison.weeklyDistribution, comparison.telemetryStats)
        : null,
    [comparing, comparison]
  );

  const seriesInk: ChartInk = mode === 'km' ? 'hydro' : 'vert';
  const compareLabel = `${CHART_SERIES_LABEL[mode]} ${compareYear}`;

  const chartData = useMemo(() => {
    const dayLabels = rows.map((row) => {
      const point = row.current ?? row.compare;
      return point ? formatShortDateFr(point.isoDate, point.week) : row.key;
    });

    const ghostLine = (data: (number | null)[]): ChartDataset<'line'> => ({
      label: compareLabel,
      data,
      borderColor: inkColor(seriesInk, GHOST_ALPHA),
      borderWidth: 2,
      borderDash: [2, 3],
      fill: false,
      tension: 0.32,
      spanGaps: true,
      pointRadius: 2,
      pointHoverRadius: 5,
      pointBackgroundColor: inkColor(seriesInk, GHOST_ALPHA),
      pointBorderColor: inkColor('paper'),
      pointBorderWidth: 1,
      order: 2,
    });

    if (mode === 'mois') {
      const current: ChartDataset<'bar'> = {
        label: CHART_SERIES_LABEL.mois,
        data: monthlyData.map((m) => m.totalAttendance),
        backgroundColor: inkColor('vert'),
        hoverBackgroundColor: inkColor('vert-strong'),
        borderRadius: 4,
      };
      if (!comparing) {
        return { labels: monthlyData.map((m) => m.monthName), datasets: [current] };
      }
      const ghost: ChartDataset<'bar'> = {
        label: compareLabel,
        data: monthlyData.map((_, i) => compareMonthly[i]?.totalAttendance ?? 0),
        backgroundColor: inkColor('vert', GHOST_ALPHA),
        hoverBackgroundColor: inkColor('vert', GHOST_ALPHA + 0.2),
        borderRadius: 4,
      };
      return {
        labels: monthlyData.map((m) => m.monthName),
        datasets: compareYear < selectedYear ? [ghost, current] : [current, ghost],
      };
    }

    if (mode === 'cumul') {
      const datasets: ChartDataset<'line'>[] = [
        {
          label: CHART_SERIES_LABEL.cumul,
          data: cumulativeSeries(rows, 'current'),
          borderColor: inkColor('vert'),
          fill: false,
          tension: 0.32,
          spanGaps: true,
          pointRadius: 2.5,
          pointHoverRadius: 5.5,
          pointBackgroundColor: inkColor('vert'),
          pointBorderColor: inkColor('paper'),
          pointBorderWidth: 1.5,
          order: 0,
        },
      ];
      if (comparing) datasets.push(ghostLine(cumulativeSeries(rows, 'compare')));
      return { labels: dayLabels, datasets };
    }

    if (mode === 'km') {
      const datasets: ChartDataset<'line'>[] = [
        {
          label: 'Kilomètres-Peloton (km)',
          data: seasonSeries(rows, 'current', (w) => w.pelotonKm),
          borderColor: inkColor('hydro'),
          fill: false,
          tension: 0.32,
          spanGaps: true,
          pointRadius: 2.5,
          pointHoverRadius: 5.5,
          pointBackgroundColor: inkColor('hydro'),
          pointBorderColor: inkColor('paper'),
          pointBorderWidth: 1.5,
          order: 0,
        },
      ];
      if (comparing) datasets.push(ghostLine(seasonSeries(rows, 'compare', (w) => w.pelotonKm)));
      return { labels: dayLabels, datasets };
    }

    const isPeak = (row: (typeof rows)[number]): boolean =>
      Boolean(row.current && row.current.count === maxRideCount && maxRideCount > 0);
    const datasets: ChartDataset<'line'>[] = [
      {
        label: CHART_SERIES_LABEL.sortie,
        data: seasonSeries(rows, 'current', (w) => w.count),
        borderColor: inkColor('vert'),
        fill: false,
        tension: 0.34,
        spanGaps: true,
        pointRadius: rows.map((row) => (isPeak(row) ? 5.5 : 2.5)),
        pointHoverRadius: 6.5,
        pointBackgroundColor: rows.map((row) =>
          isPeak(row) ? inkColor('ambre') : inkColor('vert')
        ),
        pointBorderColor: inkColor('paper'),
        pointBorderWidth: rows.map((row) => (isPeak(row) ? 2 : 1)),
        order: 0,
      },
    ];

    if (showTrend && weeklyDistribution.length >= 4) {
      let seen = 0;
      const rollingAvg = rows.map((row) => {
        if (!row.current) return null;
        seen += 1;
        const slice = weeklyDistribution.slice(Math.max(0, seen - 4), seen);
        const avg = slice.reduce((sum, item) => sum + item.count, 0) / slice.length;
        return Math.round(avg * 10) / 10;
      });

      datasets.push({
        label: 'Tendance (Moyenne mobile 4 sorties)',
        data: rollingAvg,
        borderColor: inkColor('bistre'),
        borderWidth: 2,
        borderDash: [5, 4],
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        tension: 0.38,
        spanGaps: true,
        order: 1,
      });
    }

    if (comparing) datasets.push(ghostLine(seasonSeries(rows, 'compare', (w) => w.count)));

    return { labels: dayLabels, datasets };
  }, [
    mode,
    rows,
    weeklyDistribution,
    monthlyData,
    compareMonthly,
    comparing,
    compareLabel,
    compareYear,
    selectedYear,
    seriesInk,
    showTrend,
    maxRideCount,
  ]);

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...tooltipStyle(),
        padding: 12,
        boxPadding: 4,
        titleFont: { family: 'Archivo, sans-serif', size: 12, weight: 'bold' as const },
        bodyFont: { family: 'Archivo, sans-serif', size: 12 },
        filter: (item: TooltipItem<'line' | 'bar'>): boolean =>
          item.parsed.y !== null && item.parsed.y !== undefined,
        callbacks: {
          title: (items: TooltipItem<'line' | 'bar'>[]): string => {
            if (!items || items.length === 0) return '';
            const idx = items[0].dataIndex;
            if (mode === 'mois') {
              const month = monthlyData[idx];
              if (!month) return '';
              return comparing
                ? `${month.monthName} ${selectedYear} et ${compareYear}`
                : `Mois de ${month.monthName} ${selectedYear}`;
            }
            const row = rows[idx];
            if (!row) return '';
            if (comparing) return dayMonthFull(row.key);
            const pt = row.current;
            if (!pt) return '';
            return pt.isoDate ? formatFullDateFr(pt.isoDate, pt.week) : `Sortie du ${pt.week}`;
          },
          label: (context: TooltipItem<'line' | 'bar'>): string | string[] => {
            const idx = context.dataIndex;
            const isCompare = comparing && context.dataset.label === compareLabel;
            const year = isCompare ? compareYear : selectedYear;
            if (context.dataset.label && context.dataset.label.includes('Tendance')) {
              return `  Tendance : ${context.parsed.y} cyclos (moyenne mobile)`;
            }
            if (mode === 'mois') {
              const m = (isCompare ? compareMonthly : monthlyData)[idx];
              if (!m) return `  ${context.parsed.y} cyclos`;
              const lines = [
                `Présences cumulées : ${m.totalAttendance} cyclos`,
                `Sorties tenues : ${m.eventCount}`,
                `Kilomètres-peloton : ${m.pelotonKm.toLocaleString('fr-FR')} km`,
              ];
              return comparing
                ? [`  ${year}`, ...lines.map((line) => `    ${line}`)]
                : lines.map((line) => `  ${line}`);
            }
            if (mode === 'cumul') {
              return comparing
                ? `  ${year} : ${context.parsed.y} présences cumulées`
                : `  Cumul de la saison : ${context.parsed.y} présences`;
            }
            const row = rows[idx];
            const pt = isCompare ? row?.compare : row?.current;
            if (!pt) return '';
            const rideDay = formatShortDateFr(pt.isoDate, pt.week);
            if (mode === 'sortie') {
              if (comparing) {
                return `  ${year} (${rideDay}) : ${pt.count} cyclistes sur ${pt.distance} km`;
              }
              const diffAvg =
                summary.avgSize > 0
                  ? Math.round(((pt.count - summary.avgSize) / summary.avgSize) * 100)
                  : 0;
              const sign = diffAvg > 0 ? '+' : '';
              return [
                `  Peloton : ${pt.count} cyclistes`,
                `  Distance : ${pt.distance} km (${pt.pelotonKm.toLocaleString('fr-FR')} km-peloton)`,
                `  Écart saison : ${sign}${diffAvg}% (${summary.avgSize} moy.)`,
              ];
            }
            if (mode === 'km') {
              if (comparing) {
                return `  ${year} (${rideDay}) : ${pt.pelotonKm.toLocaleString('fr-FR')} km-peloton, ${pt.count} cyclos sur ${pt.distance} km`;
              }
              return [
                `  Kilomètres-peloton : ${pt.pelotonKm.toLocaleString('fr-FR')} km`,
                `  Peloton : ${pt.count} cyclos sur ${pt.distance} km`,
              ];
            }
            return `  ${context.dataset.label || ''} : ${context.parsed.y}`;
          },
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: axisStyle().grid },
        ticks: { color: axisStyle().tick, font: { family: 'Archivo, sans-serif', size: 11 } },
      },
      x: {
        grid: { display: false },
        ticks: {
          color: axisStyle().tick,
          font: { family: 'Archivo, sans-serif', size: 11 },
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 10,
        },
      },
    },
  };

  const chartTitle = comparing
    ? `${CHART_SERIES_LABEL[mode]} ${selectedYear}, comparé à ${compareYear}`
    : `${CHART_SERIES_LABEL[mode]} ${selectedYear}`;
  const otherYears = (compareYears ?? []).filter((year) => year !== selectedYear);

  return (
    <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line dark:border-night-line pb-4 mb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
              Affluence &amp; Volume Kilométrique du Peloton
            </h3>
            <span className="rounded-full bg-brand/10 text-brand-strong dark:text-brand-soft px-2 py-0.5 text-xs font-bold uppercase tracking-wider border border-brand/20 font-narrow tabular-nums">
              Saison {selectedYear}
            </span>
            {comparing && (
              <span className="rounded-full border border-line dark:border-night-line px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow tabular-nums">
                et {compareYear}
              </span>
            )}
          </div>
          <p className="text-xs text-ink-3 dark:text-snow-3 mt-0.5">
            Évolution continue de la participation et de l&apos;effort collectif
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCompareYearChange && otherYears.length > 0 && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="compare-year-select"
                className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3"
              >
                Comparer à
              </label>
              <Select
                id="compare-year-select"
                value={comparing ? compareYear : ''}
                onValueChange={onCompareYearChange}
                options={[
                  { value: '', label: 'Aucune saison' },
                  ...otherYears.map((year) => ({ value: year, label: year })),
                ]}
                className="min-h-11 cursor-pointer rounded-md border border-line bg-paper px-2.5 text-xs font-bold tabular-nums text-ink focus:border-brand focus:outline-none sm:min-h-8 dark:border-night-line dark:bg-night-3 dark:text-snow"
              />
            </div>
          )}

          {mode === 'sortie' && (
            <button
              type="button"
              onClick={() => setShowTrend((prev) => !prev)}
              className={`rounded-md px-2.5 py-1 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border ${
                showTrend
                  ? 'border-bistre/50 bg-bistre/10 text-ink dark:text-snow'
                  : 'border-line dark:border-night-line bg-paper-2 dark:bg-night-3 text-ink-3 dark:text-snow-3 hover:text-ink'
              }`}
              title="Afficher la moyenne mobile 4 sorties pour lisser les variations"
            >
              <span className="inline-flex items-center gap-1.5 font-narrow">
                <span className="h-1.5 w-3 border-b-2 border-dashed border-current inline-block" />
                Tendance
              </span>
            </button>
          )}

          <div className="inline-flex items-center rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 p-0.5 text-xs">
            {(
              [
                ['sortie', 'Sortie'],
                ['mois', 'Mois'],
                ['km', 'Km-Peloton'],
                ['cumul', 'Cumul'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                aria-pressed={mode === key}
                className={`rounded-sm px-2.5 py-1 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer font-narrow ${
                  mode === key
                    ? 'bg-paper dark:bg-night text-ink dark:text-snow shadow-xs border border-line/60 dark:border-night-line'
                    : 'text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-snow'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4 p-3 rounded-md bg-paper-2/60 dark:bg-night-3/40 border border-line dark:border-night-line text-xs">
        <KpiFigure
          term="Peloton Moyen"
          value={formatNumber(summary.avgSize, 1)}
          unit="cyclos/sortie"
          compareYear={compareSummary ? compareYear : undefined}
          compareValue={compareSummary && `${formatNumber(compareSummary.avgSize, 1)} cyclos/sortie`}
        />
        <KpiFigure
          term="Pic de la Saison"
          value={summary.peakCount}
          unit={`cyclos ${summary.peakDate ? `(${formatLooseDate(summary.peakDate)})` : ''}`}
          compareYear={compareSummary ? compareYear : undefined}
          compareValue={
            compareSummary &&
            `${compareSummary.peakCount} cyclos${compareSummary.peakDate ? ` (${formatLooseDate(compareSummary.peakDate)})` : ''}`
          }
        />
        <KpiFigure
          term="Sorties au Compteur"
          value={summary.ridesCount}
          unit={`(${summary.totalAttendances} cyclos)`}
          compareYear={compareSummary ? compareYear : undefined}
          compareValue={
            compareSummary &&
            `${compareSummary.ridesCount} (${compareSummary.totalAttendances} cyclos)`
          }
        />
        <KpiFigure
          term="Effort Collectif"
          value={summary.totalKm.toLocaleString('fr-FR')}
          unit="km"
          compareYear={compareSummary ? compareYear : undefined}
          compareValue={compareSummary && `${compareSummary.totalKm.toLocaleString('fr-FR')} km`}
        />
      </div>

      {weeklyDistribution.length > 0 || comparing ? (
        <>
          <div className="h-72 sm:h-80 w-full">
            {mode === 'mois' ? (
              <Bar
                data={chartData as unknown as ChartData<'bar'>}
                options={options}
                aria-label={chartSummary(chartTitle, chartData)}
              />
            ) : (
              <Line
                data={chartData as unknown as ChartData<'line'>}
                options={options}
                aria-label={chartSummary(chartTitle, chartData)}
              />
            )}
          </div>

          <ul
            aria-label="Légende du graphique"
            className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-3 dark:text-snow-3"
          >
            <li className="inline-flex items-center gap-2">
              <span
                className={`${mode === 'km' ? 'bg-hydro' : 'bg-vert'} ${mode === 'mois' ? 'h-2.5 w-2.5 rounded-xs' : 'h-0.5 w-5'}`}
                aria-hidden="true"
              />
              {CHART_SERIES_LABEL[mode]}
              {comparing && ` ${selectedYear}`}
            </li>
            {comparing && (
              <li className="inline-flex items-center gap-2">
                <span
                  className={
                    mode === 'mois'
                      ? 'h-2.5 w-2.5 rounded-xs bg-vert/40'
                      : `w-5 border-b-2 border-dotted ${mode === 'km' ? 'border-hydro/40' : 'border-vert/40'}`
                  }
                  aria-hidden="true"
                />
                {compareLabel}
              </li>
            )}
            {mode === 'sortie' && maxRideCount > 0 && (
              <li className="inline-flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full border border-paper bg-ambre ring-1 ring-ambre"
                  aria-hidden="true"
                />
                Sortie la plus fréquentée ({maxRideCount} cyclistes)
              </li>
            )}
            {mode === 'sortie' && showTrend && weeklyDistribution.length >= 4 && (
              <li className="inline-flex items-center gap-2">
                <span className="w-5 border-b-2 border-dashed border-bistre" aria-hidden="true" />
                Tendance : moyenne mobile sur 4 sorties
              </li>
            )}
          </ul>
        </>
      ) : (
        <div className="flex h-60 items-center justify-center text-xs font-semibold text-ink-3">
          Aucune sortie enregistrée pour cette année
        </div>
      )}
    </div>
  );
}
