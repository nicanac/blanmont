'use client';

import React from 'react';
import type { ClubAggregatedStatistics } from '@/app/lib/clubStatistics';
import { DemocracyPopularChart, GroupCompositionChart } from '../StatsChartsVisualizations';
import { formatNumber, pluralize } from '@/app/utils/format';

interface DemocracyTabProps {
  stats: ClubAggregatedStatistics;
  selectedYear: string;
}

export default function DemocracyTab({
  stats,
  selectedYear,
}: DemocracyTabProps): React.ReactElement {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <GroupCompositionChart groupDynamics={stats.groupDynamics} />
        <DemocracyPopularChart democracy={stats.democracy} />
      </div>

      <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
        <div className="border-b border-line dark:border-night-line pb-3 mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
              Démocratie des Sorties du Samedi
            </h3>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Participation des membres aux votes hebdomadaires des tracés
            </p>
          </div>
          <span className="rounded-full bg-bois/40 dark:bg-vert/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-vert dark:text-bois font-narrow">
            Votes Ouverts
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 text-center relative overflow-hidden">
            <span className="absolute top-0 left-0 right-0 h-0.5 bg-brand" />
            <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Sorties Proposées
            </span>
            <p className="mt-1 text-2xl font-extrabold text-ink dark:text-snow tabular-nums font-narrow">
              {stats.democracy.totalSaturdayRides}
            </p>
            <p className="mt-1 text-legend text-ink-3 dark:text-snow-3">calendrier officiel</p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 text-center relative overflow-hidden">
            <span className="absolute top-0 left-0 right-0 h-0.5 bg-hydro" />
            <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Sorties Votées
            </span>
            <p className="mt-1 text-2xl font-extrabold text-ink dark:text-snow tabular-nums font-narrow">
              {stats.democracy.votedRidesCount}
            </p>
            <p className="mt-1 text-legend text-ink-3 dark:text-snow-3">soumises aux membres</p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 text-center relative overflow-hidden">
            <span className="absolute top-0 left-0 right-0 h-0.5 bg-vert" />
            <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Total Suffrages
            </span>
            <p className="mt-1 text-2xl font-extrabold text-ink dark:text-snow tabular-nums font-narrow">
              {stats.democracy.totalVotes}
            </p>
            <p className="mt-1 text-legend text-ink-3 dark:text-snow-3">voix exprimées</p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 text-center relative overflow-hidden">
            <span className="absolute top-0 left-0 right-0 h-0.5 bg-ambre" />
            <span className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
              Moyenne Votants
            </span>
            <p className="mt-1 text-2xl font-extrabold text-ink dark:text-snow tabular-nums font-narrow">
              {formatNumber(stats.democracy.avgVotesPerRide, 1)}
            </p>
            <p className="mt-1 text-legend text-ink-3 dark:text-snow-3">votes / sortie</p>
          </div>
        </div>
      </div>

      <div className="rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 p-5 sm:p-6">
        <div className="border-b border-line dark:border-night-line pb-3 mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
              Santé Administrative &amp; Adhésions
            </h3>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Cotisations statutaires, affiliation FFBC et adoption Strava
            </p>
          </div>
          <span className="rounded-full bg-ink dark:bg-snow text-paper dark:text-ink px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider font-narrow tabular-nums">
            {stats.administration.totalMembers} Adhérents
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
                Cotisations {stats.administration.cotisationSeason} payées
              </p>
              <span className="rounded-full bg-vert/15 px-2 py-0.5 text-xs font-bold font-narrow tabular-nums text-vert border border-vert/20">
                {stats.administration.cotisationComplianceRate}%
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5 font-narrow tabular-nums">
              <span className="text-2xl font-extrabold text-ink dark:text-snow tabular-nums">
                {stats.administration.cotisationPaid}
              </span>
              <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 font-sans">
                / {stats.administration.cotisationPaid + stats.administration.cotisationPending} à payer
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-xs bg-paper dark:bg-night border border-line dark:border-night-line">
              <div
                className="h-full bg-vert transition-all duration-300"
                style={{ width: `${stats.administration.cotisationComplianceRate}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-ink-3 dark:text-snow-3">
              Sans cotisation : {pluralize(stats.administration.cotisationHonorary, 'membre d’honneur', 'membres d’honneur')},{' '}
              {pluralize(stats.administration.cotisationExempt, 'non affilié')}.
              {selectedYear !== String(stats.administration.cotisationSeason) &&
                ' Les cotisations des saisons passées ne sont pas conservées.'}
            </p>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
                Licenciés Fédération FFBC
              </p>
              <span className="rounded-full bg-hydro/15 px-2 py-0.5 text-xs font-bold font-narrow tabular-nums text-hydro border border-hydro/20">
                {stats.administration.ffbcComplianceRate}%
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5 font-narrow tabular-nums">
              <span className="text-2xl font-extrabold text-ink dark:text-snow tabular-nums">
                {stats.administration.ffbcLicensedCount}
              </span>
              <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 font-sans">
                / {stats.administration.totalMembers} membres
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-xs bg-paper dark:bg-night border border-line dark:border-night-line">
              <div
                className="h-full bg-hydro transition-all duration-300"
                style={{ width: `${stats.administration.ffbcComplianceRate}%` }}
              />
            </div>
          </div>

          <div className="rounded-md border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3 font-narrow">
                Profils Strava Connectés
              </p>
              <span className="rounded-full bg-ambre/15 px-2 py-0.5 text-xs font-bold font-narrow tabular-nums text-ambre border border-ambre/20">
                {stats.administration.stravaAdoptionRate}%
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5 font-narrow tabular-nums">
              <span className="text-2xl font-extrabold text-ink dark:text-snow tabular-nums">
                {stats.administration.stravaLinkedCount}
              </span>
              <span className="text-xs font-semibold text-ink-3 dark:text-snow-3 font-sans">
                / {stats.administration.totalMembers} membres
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-xs bg-paper dark:bg-night border border-line dark:border-night-line">
              <div
                className="h-full bg-ambre transition-all duration-300"
                style={{ width: `${stats.administration.stravaAdoptionRate}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
