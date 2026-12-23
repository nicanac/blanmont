'use client';

import React, { useMemo, useState } from 'react';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { foldSearchText } from '@/app/lib/search-fold';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { groupKey } from '@/app/lib/groupLabels';
import type { LeaderboardEntry } from '@/app/lib/firebase/leaderboard';
import type { CalendarEvent, Feedback, Member, SaturdayRide, Trace, Vote } from '@/app/types';
import type { EventAttendance } from '@/app/lib/firebase/attendance';
import {
  computeClubStatistics,
  generateCarreVertCsv,
  generateClubAgSummaryCsv,
} from '@/app/lib/clubStatistics';
import {
  adminBandClass,
  adminBandTitleClass,
  adminPanelHeadClass,
  adminPanelSubtitleClass,
  adminQuietLinkClass,
  adminStatTermClass,
} from '@/app/admin/components/admin-ui';
import { cn } from '@/app/utils/cn';
import { Select } from '@/app/components/ui/Select';
import { comparableMonthIndex } from './StatsVisuals';
import StatsAgSummary from './StatsAgSummary';
import TelemetryTab from './tabs/TelemetryTab';
import CarreVertTab from './tabs/CarreVertTab';
import TracesTab from './tabs/TracesTab';
import DemocracyTab from './tabs/DemocracyTab';
import { formatNumber } from '@/app/utils/format';

interface StatsChartsProps {
  entries: LeaderboardEntry[];
  events?: CalendarEvent[];
  allAttendance?: EventAttendance[];
  traces?: Trace[];
  members?: Member[];
  saturdayRides?: SaturdayRide[];
  votes?: Vote[];
  feedback?: Feedback[];
}

type StatsTabKey = 'telemetrie' | 'carre_vert' | 'traces' | 'groupes_democratie' | 'ag_bilan';

const STATS_TABS: { key: StatsTabKey; eyebrow: string; label: string }[] = [
  { key: 'telemetrie', eyebrow: 'Direct', label: 'Télémétrie & Affluence' },
  { key: 'carre_vert', eyebrow: 'Trophée', label: 'Carré Vert & Assiduité' },
  { key: 'traces', eyebrow: 'Répertoire', label: 'Traces & Parcours GPS' },
  { key: 'groupes_democratie', eyebrow: 'Allures', label: 'Groupes & Démocratie' },
  { key: 'ag_bilan', eyebrow: 'Statuts', label: 'Bilan AG & Synthèse' },
];

function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function StatsCharts({
  entries = [],
  events = [],
  allAttendance = [],
  traces = [],
  members = [],
  saturdayRides = [],
  votes = [],
  feedback = [],
}: StatsChartsProps): React.ReactElement {
  const { label: groupLabel, key: groupBucket } = useGroupLabels();
  const [selectedYear, setSelectedYear] = useState<string>(() =>
    new Date().getFullYear().toString()
  );
  const [activeTab, setActiveTab] = useState<StatsTabKey>('telemetrie');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('all');
  const [compareYear, setCompareYear] = useState<string>('');

  const stats = useMemo(
    () =>
      computeClubStatistics({
        entries,
        events,
        allAttendance,
        traces,
        members,
        saturdayRides,
        votes,
        feedback,
        selectedYear,
      }),
    [entries, events, allAttendance, traces, members, saturdayRides, votes, feedback, selectedYear]
  );

  const previousYear = Number(selectedYear) - 1;
  const previousMonthly = useMemo(
    () =>
      computeClubStatistics({
        entries,
        events,
        allAttendance,
        traces,
        members,
        saturdayRides,
        votes,
        feedback,
        selectedYear: String(previousYear),
      }).monthlyData,
    [entries, events, allAttendance, traces, members, saturdayRides, votes, feedback, previousYear]
  );

  const comparison = useMemo(() => {
    if (!compareYear || compareYear === selectedYear) return undefined;
    const other = computeClubStatistics({
      entries,
      events,
      allAttendance,
      traces,
      members,
      saturdayRides,
      votes,
      feedback,
      selectedYear: compareYear,
    });
    return {
      weeklyDistribution: other.weeklyDistribution,
      monthlyData: other.monthlyData,
      telemetryStats: other.telemetry,
    };
  }, [entries, events, allAttendance, traces, members, saturdayRides, votes, feedback, compareYear, selectedYear]);

  const lastComparableMonth = comparableMonthIndex(selectedYear);
  const rideDates = useMemo(
    () => stats.weeklyDistribution.map((w) => w.isoDate),
    [stats.weeklyDistribution]
  );
  const hasTraceGeometry = traces.some((t) => Boolean(t.polyline));

  const displayedEntries = useMemo(() => {
    let result = stats.carreVert.processedEntries;
    if (selectedGroupFilter !== 'all') {
      result = result.filter(
        (entry) =>
          groupKey(groupBucket(entry.group || 'Sans groupe')) ===
          groupKey(groupBucket(selectedGroupFilter))
      );
    }
    if (searchQuery.trim()) {
      // Accent-insensitive: "sebastien" finds "Sébastien".
      const q = foldSearchText(searchQuery);
      result = result.filter((entry) => foldSearchText(entry.name).includes(q));
    }
    return result;
  }, [stats.carreVert.processedEntries, selectedGroupFilter, searchQuery, groupBucket]);

  const tabHints: Record<StatsTabKey, string> = {
    telemetrie: `${stats.telemetry.officialRidesCount} sorties · ${formatNumber(stats.telemetry.avgPelotonSize, 1)} en moy.`,
    carre_vert: `${stats.carreVert.activeMembers} actifs · ${stats.carreVert.totalPossibleCarres} max`,
    traces: `${stats.traces.totalTraces} tracés · ${formatNumber(stats.traces.avgTraceDistance, 1)} km en moy.`,
    groupes_democratie: `${stats.democracy.totalVotes} votes · ${
      new Set(stats.groupDynamics.groupStats.map((g) => groupBucket(g.group))).size
    } groupes`,
    ag_bilan: 'Rapport officiel · Imprimer',
  };

  return (
    <div className="space-y-6">
      <section aria-labelledby="stats-season-title" className={cn(adminBandClass, 'p-5 sm:p-6')}>
        <div className={adminPanelHeadClass}>
          <div className="min-w-0">
            <h2 id="stats-season-title" className={adminBandTitleClass}>
              Saison {selectedYear}
            </h2>
            <p className={adminPanelSubtitleClass}>
              Présences, régularité et pelotons du CC Saint-Martin Blanmont
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-2">
              <label htmlFor="year-select" className={adminStatTermClass + ' text-xs'}>
                Saison
              </label>
              <Select
                id="year-select"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="min-h-11 cursor-pointer rounded-md border border-line bg-white px-2.5 text-xs font-bold tabular-nums text-ink focus:border-brand focus:outline-none sm:min-h-9 dark:border-night-line dark:bg-night-2 dark:text-snow"
              >
                {stats.availableYears.map((year) => (
                  <option
                    key={year}
                    value={year}
                    className="bg-paper text-ink dark:bg-night-2 dark:text-snow"
                  >
                    {year}
                  </option>
                ))}
              </Select>
            </div>
            <button
              type="button"
              onClick={() =>
                triggerCsvDownload(
                  generateCarreVertCsv(stats),
                  `classement-carre-vert-${selectedYear}-cc-blanmont.csv`
                )
              }
              className={cn(adminQuietLinkClass, 'min-h-11 cursor-pointer sm:min-h-0')}
              title="Exporter le classement Carré Vert en CSV"
            >
              <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CSV Carré Vert</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerCsvDownload(
                  generateClubAgSummaryCsv(stats),
                  `bilan-officiel-ag-${selectedYear}-cc-blanmont.csv`
                )
              }
              className={cn(adminQuietLinkClass, 'min-h-11 cursor-pointer sm:min-h-0')}
              title="Exporter la synthèse de l'Assemblée Générale en CSV"
            >
              <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CSV Bilan AG</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Sous-navigation analytique"
          className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          {STATS_TABS.map((tab, i) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                aria-pressed={active}
                className={cn(
                  'flex min-h-11 cursor-pointer flex-col items-start border-t-2 pt-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                  i === STATS_TABS.length - 1 && 'col-span-2 sm:col-span-1',
                  active
                    ? 'border-ink text-ink dark:border-snow dark:text-snow'
                    : 'border-line text-ink-3 hover:border-ink-3 hover:text-ink dark:border-night-line dark:text-snow-3 dark:hover:text-snow'
                )}
              >
                <span className="font-narrow text-xs font-bold uppercase tracking-wider tabular-nums">
                  {String(i + 1).padStart(2, '0')} · {tab.eyebrow}
                </span>
                <span className="font-semiwide text-sm font-bold uppercase leading-snug tracking-tight">
                  {tab.label}
                </span>
                <span className="mt-0.5 text-xs font-normal tabular-nums text-ink-3 dark:text-snow-3">
                  {tabHints[tab.key]}
                </span>
              </button>
            );
          })}
        </nav>
      </section>

      {activeTab === 'telemetrie' && (
        <TelemetryTab
          stats={stats}
          selectedYear={selectedYear}
          previousYear={previousYear}
          previousMonthly={previousMonthly}
          lastComparableMonth={lastComparableMonth}
          compareYear={compareYear}
          onCompareYearChange={setCompareYear}
          comparison={comparison}
        />
      )}

      {activeTab === 'carre_vert' && (
        <CarreVertTab
          stats={stats}
          selectedYear={selectedYear}
          rideDates={rideDates}
          displayedEntries={displayedEntries}
          searchQuery={searchQuery}
          selectedGroupFilter={selectedGroupFilter}
          groupLabel={groupLabel}
          onSearchChange={setSearchQuery}
          onGroupFilterChange={setSelectedGroupFilter}
        />
      )}

      {activeTab === 'traces' && (
        <TracesTab stats={stats} traces={traces} hasTraceGeometry={hasTraceGeometry} />
      )}

      {activeTab === 'groupes_democratie' && (
        <DemocracyTab stats={stats} selectedYear={selectedYear} />
      )}

      {activeTab === 'ag_bilan' && <StatsAgSummary stats={stats} />}
    </div>
  );
}
