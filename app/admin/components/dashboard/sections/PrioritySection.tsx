import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, UserPlusIcon } from '@heroicons/react/24/outline';
import Badge from '@/app/components/ui/Badge';
import GroupName from '@/app/components/shared/GroupName';
import { cn } from '@/app/utils/cn';
import type { AdminDashboardData } from '../../../lib/dashboard-data';

export default function PrioritySection({
  todoLedger,
  pendingTrials,
  pendingTrialsCount,
}: Pick<AdminDashboardData, 'todoLedger' | 'pendingTrials' | 'pendingTrialsCount'>): React.ReactElement {
  return (
    <section
      aria-labelledby="priority-attention-heading"
      className="corner-ticks rounded-md border border-ambre/40 dark:border-ambre/30 bg-paper dark:bg-night-2 p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line dark:border-night-line pb-3">
        <div className="flex items-center gap-2.5">
          <UserPlusIcon
            className="h-5 w-5 text-ambre-ink dark:text-ambre shrink-0"
            aria-hidden="true"
          />
          <h2
            id="priority-attention-heading"
            className="font-semiwide text-base font-bold uppercase tracking-tight text-ink dark:text-snow"
          >
            Points d&apos;attention prioritaires
          </h2>
        </div>
        <Badge variant="warning" size="sm">
          Actions requises
        </Badge>
      </div>

      {/* The ledger: what waits, how many, since when, where to clear it. Oldest first. */}
      <table className="w-full text-xs">
        <caption className="sr-only">À traiter, le plus ancien en premier</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Nombre</th>
            <th scope="col">À traiter</th>
            <th scope="col">Plus ancien</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line dark:divide-night-line">
          {todoLedger.map((row) => (
            <tr
              key={row.key}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 py-2.5 sm:table-row"
            >
              <td className="font-narrow text-lg font-extrabold leading-none tabular-nums text-ink sm:w-12 sm:py-2.5 dark:text-snow">
                {row.count}
              </td>
              <td className="text-ink sm:py-2.5 sm:pr-3 dark:text-snow">{row.label}</td>
              <td
                className={cn(
                  'whitespace-nowrap text-right font-narrow font-bold tabular-nums sm:w-32 sm:py-2.5 sm:pr-4',
                  row.late ? 'text-brand-strong dark:text-brand-soft' : 'text-ink-3 dark:text-snow-3'
                )}
              >
                {row.ageLabel && (
                  <>
                    {row.key !== 'gpx' && <span className="sr-only">plus ancien : </span>}
                    {row.ageLabel}
                  </>
                )}
              </td>
              <td className="col-span-2 col-start-2 sm:py-2.5 sm:text-right">
                <Link
                  href={row.href}
                  className="inline-flex items-center gap-1 font-narrow font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <span>{row.action}</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {pendingTrialsCount > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line dark:border-night-line">
          {pendingTrials.slice(0, 2).map((trial) => (
            <div
              key={trial.id}
              className="rounded-md border border-line dark:border-night-line bg-paper-2 dark:bg-night p-3 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-ink dark:text-snow">{trial.name}</span>
                <Badge variant="paper" size="sm">
                  <GroupName code={trial.preferredGroup || 'B'} variant="full" />
                </Badge>
              </div>
              <p className="text-ink-3 dark:text-snow-3">
                {trial.experienceLevel || 'Intermédiaire'} · Vélo {trial.bikeType || 'Route'}
              </p>
              <div className="flex flex-wrap items-center gap-2 font-narrow tabular-nums text-ink-3 dark:text-snow-3">
                <a
                  href={`mailto:${trial.email}`}
                  className="text-brand-strong hover:underline dark:text-brand-soft"
                >
                  {trial.email}
                </a>
                {trial.phone && <span>· {trial.phone}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
