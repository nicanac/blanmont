'use client';

import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { mergeGroupStats } from '@/app/lib/groupLabels';
import {
  inkColor,
  tooltipStyle,
  axisStyle,
  CATEGORY_INKS,
  INK_BG_CLASS,
  type ChartInk,
} from '@/app/lib/inks';
import { formatLooseDate, formatNumber } from '@/app/utils/format';
import { CompassRose, MONTHS_SHORT_FR } from './StatsVisuals';
import { Select } from '@/app/components/ui/Select';
import {
  alignTimelinesByDay,
  cumulativeSeries,
  seasonSeries,
  summarizeTimeline,
} from '@/app/lib/timelineCompare';

import React, { useState, useMemo } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler,
  type ChartDataset,
  type ChartData,
  type TooltipItem,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import type {
  WeeklyTimelinePoint,
  MonthlyTimelinePoint,
  TracesCatalogStats,
  GroupDynamicsStats,
  DemocracyStats,
} from '@/app/lib/clubStatistics';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  Filler
);

export { MONTHS_SHORT_FR };
const DAYS_FULL_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS_FULL_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function formatShortDateFr(isoDate?: string, fallback: string = ''): string {
  if (!isoDate || !isoDate.includes('-')) return fallback;
  const parts = isoDate.split('-').map(Number);
  if (parts.length < 3 || isNaN(parts[1]) || isNaN(parts[2])) return fallback;
  const mIndex = parts[1] - 1;
  const monthName = MONTHS_SHORT_FR[mIndex] || '';
  return `${parts[2]} ${monthName}`;
}

function formatFullDateFr(isoDate?: string, fallback: string = ''): string {
  if (!isoDate || !isoDate.includes('-')) return fallback;
  const parts = isoDate.split('-').map(Number);
  if (parts.length < 3) return fallback;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (isNaN(d.getTime())) return fallback;
  const dayName = DAYS_FULL_FR[d.getUTCDay()];
  const monthName = MONTHS_FULL_FR[parts[1] - 1];
  return `${dayName} ${parts[2]} ${monthName} ${parts[0]}`;
}

/**
 * Accessible name of a chart canvas: its title, then the series as « label valeur » pairs (at most 12),
 * so a screen reader gets what the picture shows.
 */
export function chartSummary(
  title: string,
  data: { labels?: unknown[]; datasets: { label?: string; data: unknown[] }[] }
): string {
  const labels = data.labels ?? [];
  const MAX_POINTS = 12;
  const parts = data.datasets.map((set) => {
    // A day the series has no value (a season that did not ride) is left out.
    const present = set.data
      .map((value, i) => ({ value, label: labels[i] ?? i + 1 }))
      .filter((point) => point.value !== null && point.value !== undefined);
    const points = present.slice(0, MAX_POINTS).map((point) => `${point.label} ${point.value}`);
    const more = present.length > MAX_POINTS ? `, et ${present.length - MAX_POINTS} autres` : '';
    return `${set.label ? `${set.label} : ` : ''}${points.join(', ')}${more}`;
  });
  return `${title}. ${parts.join(' ; ') || 'Aucune donnée'}`;
}

/** Series name printed in the key of the timeline chart, per view mode. */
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
  /** Seasons the picker « Comparer à » offers; no picker when absent or empty. */
  compareYears?: string[];
  /** Season drawn over the selected one ('' = none). */
  compareYear?: string;
  onCompareYearChange?: (year: string) => void;
  /** Figures of `compareYear`; the overlay is drawn only when both are given. */
  comparison?: TimelineComparison;
}

/** Opacity of the comparison season: the same ink as the selected one, printed light. */
const GHOST_ALPHA = 0.4;

/** « 19 avril » from a `MM-DD` day of the shared calendar. */
function dayMonthFull(key: string): string {
  const [month, day] = key.split('-').map(Number);
  if (!month || !day || !MONTHS_FULL_FR[month - 1]) return key;
  return `${day} ${MONTHS_FULL_FR[month - 1].toLowerCase()}`;
}

/** One headline figure of the KPI strip, with the comparison season's under it. */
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

  // Rides of both seasons on one calendar (the selected season's rides alone when not comparing).
  const rows = useMemo(
    () => alignTimelinesByDay(weeklyDistribution, compareWeekly),
    [weeklyDistribution, compareWeekly]
  );

  // Peak ride count for visual badge highlight
  const maxRideCount = useMemo(() => {
    return Math.max(...weeklyDistribution.map((w) => w.count), 0);
  }, [weeklyDistribution]);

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

    /** The comparison season as a light dotted line under the selected one. */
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
      // Bars of a month side by side in calendar order: the older season on the left.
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

    // Default: Par Sortie with optional rolling average trendline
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
      // Moving average over the selected season's own last four rides.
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
    interaction: {
      mode: 'index' as const,
      intersect: false,
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...tooltipStyle(),
        padding: 12,
        boxPadding: 4,
        titleFont: { family: 'Archivo, sans-serif', size: 12, weight: 'bold' as const },
        bodyFont: { family: 'Archivo, sans-serif', size: 12 },
        // A season that did not ride that day has no line in the tooltip.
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
        ticks: {
          color: axisStyle().tick,
          font: { family: 'Archivo, sans-serif', size: 11 },
        },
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
      {/* Chart Header Bar */}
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

        {/* View Mode Controls & Trend Toggle */}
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
                  ? 'border-bistre/50 bg-bistre/10 text-bistre'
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

      {/* Integrated Telemetry KPI strip for instant analytical clarity */}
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

      {/* Chart Canvas */}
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

          {/* Key to every mark of the chart above */}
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

interface RidesHistogramChartProps {
  ridesBuckets: Array<{ label: string; count: number }>;
}

export function RidesHistogramChart({
  ridesBuckets,
}: RidesHistogramChartProps): React.ReactElement {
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
      tooltip: {
        ...tooltipStyle(),
        padding: 10,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: axisStyle().grid },
        ticks: {
          color: axisStyle().tick,
          font: { family: 'Archivo', size: 12 },
          stepSize: 1,
        },
      },
      x: {
        grid: { display: false },
        ticks: {
          color: axisStyle().tick,
          font: { family: 'Archivo', size: 12 },
        },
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

interface GroupCompositionChartProps {
  groupDynamics: GroupDynamicsStats;
}

/**
 * The map ink for each cycling group (design-system spot inks only), so every pace
 * group reads as a distinct, meaningful category.
 */
export function getGroupInk(name: string): ChartInk {
  const trimmed = (name || '').trim();
  const lower = trimmed.toLowerCase();

  // 1. Explicit color keywords
  if (lower.includes('vert')) return 'vert';
  if (lower.includes('bleu')) return 'hydro';
  if (lower.includes('jaune')) return 'ambre';
  if (lower.includes('rouge')) return 'brand';

  // 2. Multi-group transitions
  if (/^groupe\s*b\s*[\/-]?\s*c$/i.test(trimmed) || /^(bc|b\/c|b-c)$/i.test(trimmed))
    return 'ambre';

  // 3. Negative modifiers like A- / A -
  if (/^groupe\s*a\s*-$/i.test(trimmed) || /^a\s*-$/i.test(trimmed) || lower.includes('a-'))
    return 'bistre';

  // 4. VTT or V
  if (/^groupe\s*v(?:tt)?$/i.test(trimmed) || /^(v|vtt)$/i.test(trimmed) || lower.includes('vtt'))
    return 'vert';

  // 4b. Gravel: the bistre ink DESIGN.md reserves for gravel
  if (lower.includes('gravel')) return 'bistre';

  // 5. Group A (standard or elite)
  if (/^groupe\s*a$/i.test(trimmed) || /^a$/i.test(trimmed)) return 'brand';

  // 6. Group B
  if (/^groupe\s*b$/i.test(trimmed) || /^b$/i.test(trimmed)) return 'hydro';

  // 7. Group C
  if (/^groupe\s*c$/i.test(trimmed) || /^c$/i.test(trimmed)) return 'ink-2';

  // 8. Other single letters / abbreviations
  if (/^groupe\s*j$/i.test(trimmed) || /^j$/i.test(trimmed)) return 'ambre';
  if (/^groupe\s*r$/i.test(trimmed) || /^r$/i.test(trimmed)) return 'brand';

  // Fallbacks with word boundaries
  if (/\bvtt\b/i.test(trimmed)) return 'vert';
  if (/\b(?:groupe\s+)?a-\b/i.test(trimmed)) return 'bistre';
  if (/\b(?:groupe\s+)?bc\b/i.test(trimmed)) return 'ambre';
  if (/\b(?:groupe\s+)?a\b/i.test(trimmed)) return 'brand';
  if (/\b(?:groupe\s+)?b\b/i.test(trimmed)) return 'hydro';
  if (/\b(?:groupe\s+)?c\b/i.test(trimmed)) return 'ink-2';

  return 'ink-3';
}

/**
 * Ensures that every group in a displayed dataset receives a unique, distinct ink
 * so no two groups collide visually in charts or legends.
 */
export function resolveGroupInks(groups: Array<{ group: string }>): Map<string, ChartInk> {
  const assigned = new Map<string, ChartInk>();
  const used = new Set<ChartInk>();

  groups.forEach((g) => {
    const preferred = getGroupInk(g.group);
    const ink = used.has(preferred)
      ? (CATEGORY_INKS.find((c) => !used.has(c)) ?? preferred)
      : preferred;
    assigned.set(g.group, ink);
    used.add(ink);
  });

  return assigned;
}

export function GroupCompositionChart({
  groupDynamics,
}: GroupCompositionChartProps): React.ReactElement {
  const { label: groupLabel, settings } = useGroupLabels();
  // Merged codes (A + A-) become one slice under their group name.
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

interface TracesDistanceChartProps {
  tracesStats: TracesCatalogStats;
}

export function TracesDistanceChart({ tracesStats }: TracesDistanceChartProps): React.ReactElement {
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
      tooltip: {
        ...tooltipStyle(),
        padding: 10,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: axisStyle().grid },
        ticks: {
          color: axisStyle().tick,
          font: { family: 'Archivo', size: 12 },
          stepSize: 1,
        },
      },
      x: {
        grid: { display: false },
        ticks: {
          color: axisStyle().tick,
          font: { family: 'Archivo', size: 12 },
        },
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

interface TracesDirectionChartProps {
  tracesStats: TracesCatalogStats;
}

export function TracesDirectionChart({
  tracesStats,
}: TracesDirectionChartProps): React.ReactElement {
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
interface DemocracyPopularChartProps {
  democracy: DemocracyStats;
}

export function DemocracyPopularChart({
  democracy,
}: DemocracyPopularChartProps): React.ReactElement {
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
      tooltip: {
        ...tooltipStyle(),
        padding: 10,
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: axisStyle().grid },
        ticks: {
          color: axisStyle().tick,
          font: { family: 'Archivo', size: 12 },
          stepSize: 1,
        },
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
