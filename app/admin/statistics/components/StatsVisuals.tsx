'use client';

import React from 'react';
import { parseDateInfo } from '@/app/lib/carreVert';
import type {
  CarreVertStats,
  MonthlyTimelinePoint,
  TracesCatalogStats,
  WeeklyTimelinePoint,
} from '@/app/lib/clubStatistics';
import { formatLooseDate } from '@/app/utils/format';
import { cn } from '@/app/utils/cn';
import { monthIntensityClass } from './chartInks';

export const MONTHS_SHORT_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

// ── Season comparison ──────────────────────────────────────────────────────

export type MonthlyMeasure = 'pelotonKm' | 'pelotonElevation' | 'eventCount' | 'totalAttendance';

export interface SeasonDelta {
  current: number;
  previous: number;
  /** Whole-number % change, null when the previous season has nothing to compare with. */
  percent: number | null;
}

/**
 * Last month (0-based) that both seasons can be compared on: the current month while the
 * selected season is still running, otherwise the whole year.
 */
export function comparableMonthIndex(selectedYear: string, now: Date = new Date()): number {
  return Number(selectedYear) === now.getFullYear() ? now.getMonth() : 11;
}

/**
 * Same-period comparison of one monthly measure (January to `lastMonthIndex` in both seasons),
 * so a season in progress is not measured against a full previous year.
 */
export function seasonDelta(
  current: MonthlyTimelinePoint[],
  previous: MonthlyTimelinePoint[],
  measure: MonthlyMeasure,
  lastMonthIndex: number
): SeasonDelta {
  const sum = (points: MonthlyTimelinePoint[]): number =>
    points.filter((p) => p.monthIndex - 1 <= lastMonthIndex).reduce((acc, p) => acc + (p[measure] || 0), 0);
  const cur = sum(current);
  const prev = sum(previous);
  return { current: cur, previous: prev, percent: prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null };
}

/** Month-by-month values up to the comparable month, for a sparkline. */
export function monthlySeries(points: MonthlyTimelinePoint[], measure: MonthlyMeasure, lastMonthIndex: number): number[] {
  return points.filter((p) => p.monthIndex - 1 <= lastMonthIndex).map((p) => p[measure] || 0);
}

/** "▲ +12 % vs 2025" with the arrow carrying the direction, never colour alone. */
export function DeltaChip({ delta, previousYear }: { delta: SeasonDelta; previousYear: number }): React.ReactElement | null {
  if (delta.percent === null) return null;
  const up = delta.percent > 0;
  const flat = delta.percent === 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-narrow text-xs font-bold tabular-nums',
        flat ? 'text-ink-3 dark:text-snow-3' : up ? 'text-vert-strong dark:text-vert-vif' : 'text-brand-strong dark:text-brand-soft'
      )}
      title={`Même période en ${previousYear} : ${delta.previous.toLocaleString('fr-BE')}`}
    >
      <span aria-hidden="true">{flat ? '=' : up ? '▲' : '▼'}</span>
      {up ? '+' : ''}
      {delta.percent}&nbsp;% <span className="font-normal text-ink-3 dark:text-snow-3">vs {previousYear}</span>
    </span>
  );
}

/** Month-by-month line, ink from `currentColor`; the last value is dotted. */
export function Sparkline({ values, label, className }: { values: number[]; label: string; className?: string }): React.ReactElement | null {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const step = 100 / (values.length - 1);
  const y = (v: number): number => 22 - (v / max) * 20;
  const points = values.map((v, i) => `${(i * step).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  return (
    <svg viewBox="-2 0 104 24" preserveAspectRatio="none" role="img" aria-label={label} className={cn('h-6 w-28 overflow-visible', className)}>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={100} cy={y(values[values.length - 1])} r={2.5} fill="currentColor" />
    </svg>
  );
}

// ── Ride calendar (one cell per ride day) ──────────────────────────────────

export function groupRidesByMonth(rides: WeeklyTimelinePoint[]): WeeklyTimelinePoint[][] {
  const months: WeeklyTimelinePoint[][] = Array.from({ length: 12 }, () => []);
  for (const ride of rides) {
    const m = Number(ride.isoDate.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) months[m].push(ride);
  }
  return months;
}

export function RideCalendar({ rides }: { rides: WeeklyTimelinePoint[] }): React.ReactElement {
  const months = groupRidesByMonth(rides);
  const max = Math.max(...rides.map((r) => r.count), 1);
  return (
    <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
      {months.map((monthRides, i) => {
        const total = monthRides.reduce((acc, r) => acc + r.count, 0);
        return (
          <li
            key={MONTHS_SHORT_FR[i]}
            aria-label={`${MONTHS_SHORT_FR[i]} : ${monthRides.length} sorties, ${total} présences`}
            className="flex flex-col gap-2 rounded-md border border-line bg-paper-2 p-2.5 dark:border-night-line dark:bg-night-3"
          >
            <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">{MONTHS_SHORT_FR[i]}</span>
            <span className="flex min-h-10 flex-wrap content-start gap-1" aria-hidden="true">
              {monthRides.length === 0 ? (
                <span className="h-4 w-4 rounded-xs bg-line dark:bg-night-line" />
              ) : (
                monthRides.map((r) => (
                  <span
                    key={r.isoDate}
                    className={cn('h-4 w-4 rounded-xs bg-vert', monthIntensityClass(r.count / max))}
                    title={`${formatLooseDate(r.isoDate)} : ${r.count} cyclistes`}
                  />
                ))
              )}
            </span>
            <span className="font-narrow text-xs font-bold tabular-nums text-ink dark:text-snow">{total}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ── Compass rose of the trace catalogue ────────────────────────────────────

const ROSE_ANGLES: Record<string, number> = { Nord: 0, Est: 90, Sud: 180, Ouest: 270 };

export function roseCounts(distribution: TracesCatalogStats['directionDistribution']): {
  petals: Array<{ key: string; angle: number; count: number; label: string }>;
  centre: { count: number; label: string };
} {
  const petals = Object.entries(ROSE_ANGLES).map(([key, angle]) => {
    const hit = distribution.find((d) => d.direction.startsWith(key));
    return { key, angle, count: hit?.count ?? 0, label: hit?.direction ?? key };
  });
  const centre = distribution.find((d) => d.direction.startsWith('Centre'));
  return { petals, centre: { count: centre?.count ?? 0, label: centre?.direction ?? 'Centre' } };
}

export function CompassRose({ distribution }: { distribution: TracesCatalogStats['directionDistribution'] }): React.ReactElement {
  const { petals, centre } = roseCounts(distribution);
  const max = Math.max(...petals.map((p) => p.count), centre.count, 1);
  const summary = [...petals, centre].map((p) => `${p.label} ${p.count}`).join(', ');
  return (
    <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-2">
      <svg viewBox="-110 -110 220 220" role="img" aria-label={`Rose des directions : ${summary}`} className="mx-auto h-56 w-56">
        <circle r={96} fill="none" className="stroke-line dark:stroke-night-line" strokeDasharray="2 4" />
        <circle r={56} fill="none" className="stroke-line dark:stroke-night-line" strokeDasharray="2 4" />
        <g className="rose-turn">
          {petals.map((p) => {
            const len = 18 + (p.count / max) * 76;
            return (
              <path
                key={p.key}
                d={`M0 0 L-11 ${-len * 0.42} L0 ${-len} L11 ${-len * 0.42} Z`}
                transform={`rotate(${p.angle})`}
                className="fill-hydro/70 stroke-paper dark:stroke-night-2"
                strokeWidth={2}
              >
                <title>{`${p.label} : ${p.count} parcours`}</title>
              </path>
            );
          })}
        </g>
        <circle r={6 + (centre.count / max) * 12} className="fill-brand stroke-paper dark:stroke-night-2" strokeWidth={2}>
          <title>{`${centre.label} : ${centre.count} parcours`}</title>
        </circle>
        {petals.map((p) => (
          <text
            key={p.key}
            x={Math.sin((p.angle * Math.PI) / 180) * 104}
            y={-Math.cos((p.angle * Math.PI) / 180) * 104}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-ink-3 font-narrow text-[11px] font-bold dark:fill-snow-3"
          >
            {p.key === 'Ouest' ? 'O' : p.key[0]}
          </text>
        ))}
      </svg>
      <ul className="space-y-1.5 text-xs">
        {[...petals, { ...centre, key: 'Centre' }].map((p) => (
          <li key={p.key} className="flex items-center justify-between gap-3 border-b border-line pb-1.5 dark:border-night-line">
            <span className="flex items-center gap-2 text-ink-2 dark:text-snow-2">
              <span aria-hidden="true" className={cn('h-2.5 w-2.5 rounded-xs', p.key === 'Centre' ? 'bg-brand' : 'bg-hydro/70')} />
              {p.label}
            </span>
            <span className="font-narrow font-bold tabular-nums text-ink dark:text-snow">{p.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Carré Vert: podium and attendance strip ────────────────────────────────

const PODIUM_STEP: Record<number, { order: string; height: string; rule: string }> = {
  1: { order: 'order-2', height: 'h-24', rule: 'border-t-ambre' },
  2: { order: 'order-1', height: 'h-16', rule: 'border-t-ink-3 dark:border-t-snow-3' },
  3: { order: 'order-3', height: 'h-12', rule: 'border-t-bistre' },
};

export function CarreVertPodium({ podium }: { podium: CarreVertStats['podium'] }): React.ReactElement | null {
  const top = podium.filter((p) => p.rank <= 3 && p.rides > 0);
  if (top.length === 0) return null;
  return (
    <ol aria-label="Podium du Carré Vert" className="grid grid-cols-3 items-end gap-2 sm:gap-4">
      {top.map((p) => {
        const step = PODIUM_STEP[p.rank];
        return (
          <li key={p.rank} className={cn('flex min-w-0 flex-col items-center text-center', step.order)}>
            <span className="w-full truncate text-sm font-bold text-ink dark:text-snow" title={p.name}>
              {p.name}
            </span>
            <span className="font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3">
              {p.rides} carrés · {p.percent}&nbsp;%
            </span>
            <span
              className={cn(
                'stamp-in mt-2 flex w-full items-start justify-center rounded-sm border border-line border-t-4 bg-paper-2 pt-2 font-wide text-2xl font-extrabold tabular-nums text-ink dark:border-night-line dark:bg-night-3 dark:text-snow',
                step.height,
                step.rule
              )}
            >
              {p.rank}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** ISO dates a member rode, from the leaderboard's display dates ("3/1/2026"). */
export function attendedIsoDates(dates: string[]): Set<string> {
  const set = new Set<string>();
  for (const d of dates) {
    const info = parseDateInfo(d);
    if (info) set.add(info.isoDate);
  }
  return set;
}

/** One tick per club ride of the season, filled when the member was there. */
export function AttendanceStrip({ rideDates, dates }: { rideDates: string[]; dates: string[] }): React.ReactElement {
  const attended = attendedIsoDates(dates);
  const present = rideDates.filter((d) => attended.has(d)).length;
  return (
    <span role="img" aria-label={`Présent à ${present} sorties sur ${rideDates.length}`} className="flex h-3 items-stretch gap-px">
      {rideDates.map((d) => (
        <span
          key={d}
          className={cn('w-[3px] rounded-[1px]', attended.has(d) ? 'bg-vert' : 'bg-line dark:bg-night-line')}
        />
      ))}
    </span>
  );
}
