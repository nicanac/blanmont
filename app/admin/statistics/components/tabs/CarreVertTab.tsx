'use client';

import React from 'react';
import { MagnifyingGlassIcon, SparklesIcon, TrophyIcon } from '@heroicons/react/24/outline';
import { CYCLING_GROUPS } from '@/app/constants/cycling';
import type { ClubAggregatedStatistics } from '@/app/lib/clubStatistics';
import { AttendanceStrip, CarreVertPodium } from '../StatsVisuals';
import { RidesHistogramChart } from '../StatsChartsVisualizations';

function getTierBadgeStyle(tier: string): string {
  switch (tier) {
    case 'or':
      return 'bg-bois/40 text-vert-strong dark:text-bois border-vert/30';
    case 'argent':
      return 'bg-hydro/8 text-hydro dark:text-hydro-soft border-hydro/30';
    case 'bronze':
      return 'bg-ambre/15 text-ambre-ink dark:text-ambre border-ambre/30';
    case 'peloton':
      return 'bg-paper-2 dark:bg-night-3 text-ink-2 dark:text-snow-2 border-line dark:border-night-line';
    default:
      return 'bg-paper-2 dark:bg-night-3 text-ink-3 dark:text-snow-3 border-line dark:border-night-line';
  }
}

function getTierLabel(tier: string): string {
  switch (tier) {
    case 'or':
      return "Carré d'Or (≥80%)";
    case 'argent':
      return "Carré d'Argent (60-79%)";
    case 'bronze':
      return 'Carré de Bronze (40-59%)';
    case 'peloton':
      return 'Peloton (20-39%)';
    default:
      return 'Occasionnel (<20%)';
  }
}

interface CarreVertTabProps {
  stats: ClubAggregatedStatistics;
  selectedYear: string;
  rideDates: string[];
  displayedEntries: ClubAggregatedStatistics['carreVert']['processedEntries'];
  searchQuery: string;
  selectedGroupFilter: string;
  groupLabel: (code: string) => string;
  onSearchChange: (value: string) => void;
  onGroupFilterChange: (value: string) => void;
}

export default function CarreVertTab({
  stats,
  selectedYear,
  rideDates,
  displayedEntries,
  searchQuery,
  selectedGroupFilter,
  groupLabel,
  onSearchChange,
  onGroupFilterChange,
}: CarreVertTabProps): React.ReactElement {
  return (
    <div className="space-y-6">
      <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line dark:border-night-line pb-3 mb-4">
          <div>
            <h3 className="flex items-center gap-2 font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
              <TrophyIcon className="h-5 w-5 text-ambre" />
              <span>Paliers d&apos;Honneur du Carré Vert</span>
            </h3>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Règle officielle : 1 carré maximum par week-end (samedi ou dimanche) + sorties
              semaine retenues
            </p>
          </div>
          <span className="text-xs font-bold text-ink dark:text-snow bg-paper-2 dark:bg-night-3 px-2.5 py-1 rounded-md border border-line dark:border-night-line font-narrow tabular-nums">
            {stats.carreVert.totalPossibleCarres} carrés possibles
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-md border border-vert/30 bg-bois/40 dark:bg-vert/20 p-3 text-center">
            <span className="text-xs font-extrabold uppercase tracking-wider text-vert dark:text-bois font-narrow">
              Carré d&apos;Or (≥80%)
            </span>
            <p className="mt-1 text-2xl font-extrabold text-vert-strong dark:text-bois tabular-nums font-narrow">
              {stats.carreVert.tiersDistribution.or}
            </p>
            <p className="text-xs text-vert dark:text-bois/80">piliers du peloton</p>
          </div>

          <div className="rounded-md border border-hydro/30 bg-hydro/10 dark:bg-hydro/20 p-3 text-center">
            <span className="text-xs font-extrabold uppercase tracking-wider text-hydro font-narrow">
              Argent (60–79%)
            </span>
            <p className="mt-1 text-2xl font-extrabold text-hydro tabular-nums font-narrow">
              {stats.carreVert.tiersDistribution.argent}
            </p>
            <p className="text-xs text-hydro/80">très réguliers</p>
          </div>

          <div className="rounded-md border border-ambre/30 bg-ambre/10 dark:bg-ambre/20 p-3 text-center">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ambre font-narrow">
              Bronze (40–59%)
            </span>
            <p className="mt-1 text-2xl font-extrabold text-ambre tabular-nums font-narrow">
              {stats.carreVert.tiersDistribution.bronze}
            </p>
            <p className="text-xs text-ambre/80">fidèles</p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 p-3 text-center">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Peloton (20–39%)
            </span>
            <p className="mt-1 text-2xl font-extrabold text-ink dark:text-snow tabular-nums font-narrow">
              {stats.carreVert.tiersDistribution.peloton}
            </p>
            <p className="text-xs text-ink-3 dark:text-snow-3">occasionnels</p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 p-3 text-center">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Occasionnel (&lt;20%)
            </span>
            <p className="mt-1 text-2xl font-extrabold text-ink dark:text-snow tabular-nums font-narrow">
              {stats.carreVert.tiersDistribution.occasionnel}
            </p>
            <p className="text-xs text-ink-3 dark:text-snow-3">en reprise</p>
          </div>
        </div>
      </div>

      {stats.carreVert.podium.some((p) => p.rides > 0) && (
        <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
          <div className="border-b border-line dark:border-night-line pb-3 mb-6">
            <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
              Podium du Carré Vert {selectedYear}
            </h3>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Les trois cyclistes les plus réguliers de la saison
            </p>
          </div>
          <CarreVertPodium podium={stats.carreVert.podium} />
        </div>
      )}

      <RidesHistogramChart ridesBuckets={stats.carreVert.ridesBuckets} />

      <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 overflow-hidden">
        <div className="border-b border-line dark:border-night-line p-4 sm:p-5 bg-paper dark:bg-night-2">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold uppercase tracking-tight text-ink dark:text-snow font-semiwide">
                  Classement Officiel du Carré Vert {selectedYear}
                </h2>
                <span className="rounded-full bg-ink dark:bg-snow px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-paper dark:text-ink font-narrow tabular-nums">
                  {displayedEntries.length} Inscrits
                </span>
              </div>
              <p className="text-xs text-ink-3 dark:text-snow-3">
                Tableau officiel de régularité pour l&apos;attribution du trophée annuel
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px]">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-3" />
                <input
                  id="stats-cyclist-search"
                  type="text"
                  aria-label="Rechercher un cycliste"
                  placeholder="Rechercher un cycliste..."
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="w-full rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 py-1.5 pl-9 pr-3 text-xs font-semibold text-ink dark:text-snow placeholder:text-ink-3 dark:placeholder:text-snow-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>

              <div className="flex items-center rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night-3 p-0.5 text-xs">
                {['all', ...CYCLING_GROUPS].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onGroupFilterChange(g)}
                    className={`rounded-sm px-2.5 py-1 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      selectedGroupFilter === g
                        ? 'bg-paper dark:bg-night text-ink dark:text-snow'
                        : 'text-ink-3 dark:text-snow-3 hover:text-ink dark:hover:text-snow'
                    }`}
                  >
                    {g === 'all' ? 'Tous' : groupLabel(g)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="max-h-[500px] overflow-x-auto table-stack overflow-y-auto">
          <table className="min-w-full divide-y divide-line dark:divide-night-line">
            <thead className="bg-paper-2 dark:bg-night-3 sticky top-0 z-10">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Rang
                </th>
                <th className="px-5 py-3 text-left text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Membre
                </th>
                <th className="px-5 py-3 text-left text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Groupe
                </th>
                <th className="px-5 py-3 text-left text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Palier de Mérite
                </th>
                <th className="px-5 py-3 text-right text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Carrés Validés
                </th>
                <th className="px-5 py-3 text-left text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Régularité
                </th>
                <th className="px-5 py-3 text-right text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                  Taux d&apos;Assiduité
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line dark:divide-night-line bg-paper dark:bg-night-2 text-xs">
              {displayedEntries.length > 0 ? (
                displayedEntries.map((entry, index) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-paper-2/50 dark:hover:bg-night-3/50 transition-colors duration-150"
                  >
                    <td
                      data-label="Rang"
                      className="whitespace-nowrap px-5 py-3 font-extrabold text-ink dark:text-snow"
                    >
                      {index === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-sm bg-ambre/20 px-2 py-0.5 text-xs font-bold text-ambre-ink dark:text-ambre border border-ambre/40 font-narrow tabular-nums">
                          1er
                        </span>
                      ) : index === 1 ? (
                        <span className="inline-flex items-center gap-1 rounded-sm bg-paper-2 dark:bg-night-3 px-2 py-0.5 text-xs font-bold text-ink dark:text-snow border border-line-strong dark:border-night-line font-narrow tabular-nums">
                          2e
                        </span>
                      ) : index === 2 ? (
                        <span className="inline-flex items-center gap-1 rounded-sm bg-bistre/15 px-2 py-0.5 text-xs font-bold text-bistre-ink dark:text-bistre border border-bistre/30 font-narrow tabular-nums">
                          3e
                        </span>
                      ) : (
                        <span className="text-ink-3 dark:text-snow-3 tabular-nums pl-1.5 font-bold font-narrow">
                          {index + 1}
                        </span>
                      )}
                    </td>

                    <td
                      data-label="Membre"
                      className="whitespace-nowrap px-5 py-3 font-bold text-ink dark:text-snow"
                    >
                      {entry.name}
                      {index === 0 && entry.rides > 0 && (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-ambre font-narrow">
                          <SparklesIcon className="h-3.5 w-3.5" />
                          Champion
                        </span>
                      )}
                    </td>

                    <td data-label="Groupe" className="whitespace-nowrap px-5 py-3">
                      <span className="inline-flex rounded-xs px-2 py-0.5 text-xs font-bold uppercase tracking-wider bg-paper-2 dark:bg-night-3 text-ink-2 dark:text-snow-2 border border-line dark:border-night-line font-narrow">
                        {entry.group ? groupLabel(entry.group) : 'Sans groupe'}
                      </span>
                    </td>

                    <td data-label="Palier de Mérite" className="whitespace-nowrap px-5 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold border font-narrow ${getTierBadgeStyle(
                          entry.tier
                        )}`}
                      >
                        {getTierLabel(entry.tier)}
                      </span>
                    </td>

                    <td
                      data-label="Carrés Validés"
                      className="whitespace-nowrap px-5 py-3 text-right font-extrabold text-ink dark:text-snow tabular-nums font-narrow"
                    >
                      {entry.rides}
                    </td>

                    <td data-label="Régularité" className="whitespace-nowrap px-5 py-3">
                      <AttendanceStrip rideDates={rideDates} dates={entry.dates} />
                    </td>

                    <td data-label="Taux d'Assiduité" className="whitespace-nowrap px-5 py-3 text-right">
                      <div
                        className="flex items-center justify-end gap-2.5"
                        title={`${entry.rides} sur ${stats.carreVert.totalPossibleCarres} carrés possibles`}
                      >
                        <span className="w-9 text-right font-bold text-ink dark:text-snow tabular-nums font-narrow">
                          {entry.percent}%
                        </span>
                        <div className="h-2 w-20 overflow-hidden rounded-xs bg-paper-2 dark:bg-night-3 border border-line dark:border-night-line">
                          <div
                            className="h-full rounded-xs bg-vert transition-all duration-300"
                            style={{ width: `${Math.min(entry.percent, 100)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-center text-xs font-semibold text-ink-3 dark:text-snow-3"
                  >
                    Aucun cycliste ne correspond à votre recherche.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
