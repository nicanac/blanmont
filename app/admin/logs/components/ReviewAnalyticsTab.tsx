'use client';

import React from 'react';
import {
  ChartBarIcon,
  ClockIcon,
  ArrowDownTrayIcon,
  GlobeAltIcon,
} from '@heroicons/react/24/outline';
import { LogCategory } from '@/app/types/logging';
import { HeatGrid } from '@/app/components/carte/HeatGrid';
import { SegmentBar } from '@/app/components/carte/SegmentBar';
import type { ChartInk } from '@/app/lib/inks';
import { DAY_LABELS, DAY_SHORT, peakSlot } from '@/app/lib/logging/activity-heat';
import type { ActivityAnalytics } from '@/app/lib/logging/activity-report';
import { pluralize } from '@/app/utils/format';
import JournalFiguresStatus from './JournalFiguresStatus';
import { useJournalFigures } from './useJournalFigures';

const CATEGORY_ROWS: { id: LogCategory; label: string; ink: ChartInk }[] = [
  { id: 'navigation', label: 'Navigation & GPX', ink: 'hydro' },
  { id: 'participation', label: 'Sorties & Votes', ink: 'vert' },
  { id: 'auth', label: 'Authentification', ink: 'ambre' },
  { id: 'admin', label: 'Administration', ink: 'bistre' },
  { id: 'security', label: 'Sécurité & Alertes', ink: 'brand' },
  { id: 'technical', label: 'Erreurs techniques', ink: 'ink-3' },
];

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const pct = (n: number, total: number): number => (total > 0 ? Math.round((n / total) * 100) : 0);
/** "25/11" from a YYYY-MM-DD day. */
const dayMonth = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** « Analyse & Chronologie »: the last 14 Brussels days, counted on the server over every event. */
export default function ReviewAnalyticsTab(): React.ReactElement {
  const { data, failed, retry } = useJournalFigures<ActivityAnalytics>(
    '/api/logs?analytics=true',
    'analytics'
  );
  if (!data) return <JournalFiguresStatus failed={failed} onRetry={retry} />;
  return <AnalyticsCharts data={data} />;
}

/** Ranked routes with their count in words: « 12 téléchargements ». */
function TopRoutes({
  title,
  routes,
  unit,
  empty,
}: {
  title: string;
  routes: { title: string; count: number }[];
  unit: string;
  empty: string;
}): React.ReactElement {
  return (
    <section className="space-y-2">
      <h5 className="text-xs font-bold text-ink-2 dark:text-snow-2">{title}</h5>
      {routes.length === 0 ? (
        <p className="text-xs text-ink-3 dark:text-snow-3">{empty}</p>
      ) : (
        <ol className="space-y-2">
          {routes.map((route, idx) => (
            <li
              key={route.title}
              className="flex items-center justify-between gap-2 p-2 rounded-md bg-paper-2 dark:bg-night-2 border border-line/60 dark:border-night-line/60 text-xs"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-vert/15 text-vert-strong dark:text-vert-vif font-narrow tabular-nums font-bold text-micro flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="font-medium text-ink dark:text-snow truncate">{route.title}</span>
              </span>
              <span className="font-narrow tabular-nums font-bold text-ink dark:text-snow shrink-0">
                {pluralize(route.count, unit)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function AnalyticsCharts({ data }: { data: ActivityAnalytics }): React.ReactElement {
  const { daily: dailyDistribution, weekHours, topDownloads, topVisits } = data;
  const dailyMax = Math.max(1, ...dailyDistribution.map((d) => d.count));
  const peak = peakSlot(weekHours);
  const weekend = weekHours.slice(5).flat().reduce((a, n) => a + n, 0);
  const weekday = weekHours.slice(0, 5).flat().reduce((a, n) => a + n, 0);
  const categoryStats = CATEGORY_ROWS.map((r) => ({
    key: r.id,
    label: r.label,
    value: data.byCategory[r.id],
    ink: r.ink,
  }));

  return (
    <div className="space-y-6">
      {/* 14-Day Activity Histogram */}
      <div className="p-4 rounded-lg bg-paper-2 dark:bg-night-2 border border-line dark:border-night-line">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ChartBarIcon className="w-5 h-5 text-brand" />
            <h3 className="font-wide font-extrabold uppercase text-sm text-ink dark:text-snow">
              Fréquentation Quotidienne (14 derniers jours)
            </h3>
          </div>
          <span className="text-xs font-narrow tabular-nums text-ink-3 dark:text-snow-3">
            Total : {data.total} événement{data.total > 1 ? 's' : ''}
          </span>
        </div>

        {/* Histogram: SVG bars, heights as attributes; one reading for screen readers. */}
        <svg
          viewBox={`0 0 ${dailyDistribution.length * 10} 100`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Fréquentation des 14 derniers jours : ${dailyDistribution
            .map((d) => `${dayMonth(d.date)} ${d.count}`)
            .join(', ')}`}
          className="block h-36 w-full border-b border-line dark:border-night-line"
        >
          {dailyDistribution.map((d, i) => {
            const height = d.count > 0 ? Math.max(4, (d.count / dailyMax) * 92) : 0;
            return (
              <rect
                key={d.date}
                x={i * 10 + 1.5}
                y={100 - height}
                width={7}
                height={height}
                className="fill-vert"
              >
                <title>{`${dayMonth(d.date)} : ${d.count} événement${d.count > 1 ? 's' : ''}`}</title>
              </rect>
            );
          })}
        </svg>
        <div aria-hidden="true" className="mt-1.5 grid grid-flow-col auto-cols-fr">
          {dailyDistribution.map((d, i) => (
            <span
              key={d.date}
              className="text-center font-narrow text-micro tabular-nums text-ink-3 dark:text-snow-3"
            >
              {/* Every other date on phones keeps the labels legible. */}
              <span className={i % 2 === 1 ? 'max-sm:invisible' : undefined}>{dayMonth(d.date)}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Day × hour heat grid (Brussels time), replacing the four time-slot bars and the
          weekend / weekday bars: the weekend rows and the busy hours read in one view. */}
      <div className="p-4 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClockIcon className="w-4 h-4 text-hydro" aria-hidden="true" />
            <h4 className="font-narrow font-bold uppercase tracking-wider text-xs text-ink dark:text-snow">
              Activité par jour et par heure
            </h4>
          </div>
          <p className="font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3">
            Week-end {weekend} ({pct(weekend, weekend + weekday)} %) · Semaine {weekday} (
            {pct(weekday, weekend + weekday)} %)
            {peak && ` · Pic : ${DAY_LABELS[peak.day].toLowerCase()} ${peak.hour} h`}
          </p>
        </div>
        <HeatGrid
          caption="Événements par jour de la semaine et par heure (heure de Bruxelles)"
          ink="hydro"
          rows={DAY_SHORT.map((label, i) => ({ key: String(i), label, text: DAY_LABELS[i] }))}
          // Dense cells so the 24 hours fit a phone; an hour label every 3 hours.
          dense
          cols={HOURS.map((h) => ({ key: String(h), label: h % 3 === 0 ? String(h) : '', text: `${h} h` }))}
          value={(r, c) => weekHours[Number(r)][Number(c)]}
          cellLabel={(r, c, n) =>
            `${r.text}, ${c.text} : ${n} événement${n > 1 ? 's' : ''}`
          }
        />
        <p className="text-legend text-ink-3 dark:text-snow-3">Heure de Bruxelles, de 0 h à 23 h.</p>
      </div>

      {/* Leaderboard of Top GPX Downloads & Category Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Top GPX Downloads */}
        <div className="p-4 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <ArrowDownTrayIcon className="w-4 h-4 text-vert" />
            <h4 className="font-narrow font-bold uppercase tracking-wider text-xs text-ink dark:text-snow">
              Parcours les plus demandés
            </h4>
          </div>

          <TopRoutes
            title="GPX téléchargés"
            routes={topDownloads}
            unit="téléchargement"
            empty="Aucun téléchargement GPX sur les 14 derniers jours."
          />
          <TopRoutes
            title="Fiches consultées"
            routes={topVisits}
            unit="visite"
            empty="Aucune fiche de parcours consultée sur les 14 derniers jours."
          />
        </div>

        {/* Category Breakdown */}
        <div className="p-4 rounded-lg bg-paper dark:bg-night border border-line dark:border-night-line space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <GlobeAltIcon className="w-4 h-4 text-ambre" />
            <h4 className="font-narrow font-bold uppercase tracking-wider text-xs text-ink dark:text-snow">
              Ventilation par Typologie d&apos;Activité
            </h4>
          </div>

          <SegmentBar label="Activité par typologie" segments={categoryStats} legend barClassName="h-2.5" />
        </div>
      </div>
    </div>
  );
}
