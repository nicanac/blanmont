'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import type { DepartureCount } from '../lib/pointage-express';
import { adminBandClass } from '../../components/admin-ui';

/**
 * Sticky summary bar: sticks inside the content column (never over the sidebar), hairline only.
 * When ticks wait on this device for the network, it says how many and offers to send them now.
 */
export default function StickySummaryBar({
  present,
  total,
  progress = null,
  pending = 0,
  isSyncing = false,
  onSync,
}: {
  present: number;
  total: number;
  /** Riders checked in against riders expected (poll); null when the poll gives no expected number. */
  progress?: DepartureCount | null;
  /** Ticks kept on this device until the network comes back (every ride). */
  pending?: number;
  isSyncing?: boolean;
  onSync?: () => void;
}): React.ReactElement {
  return (
    <div data-bottom-bar className={cn(adminBandClass, 'sticky bottom-0 z-30 px-4 py-3')}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full bg-vert" aria-hidden="true" />
            <span className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink dark:text-snow">
              {progress
                ? `${present} / ${progress.expected} attendus`
                : `${present} au départ (${Math.round((present / (total || 1)) * 100)}%)`}
            </span>
          </p>
          {/* Graduated like the sheet's scale bar: one tick per expected rider (up to 20). */}
          {progress && (
            <ProgressTick
              value={progress.present}
              max={progress.expected}
              label="Départ du peloton"
              valueText={`${progress.present} pointé${progress.present > 1 ? 's' : ''} sur ${progress.expected} attendu${progress.expected > 1 ? 's' : ''} d’après le sondage`}
              className="w-32 sm:w-48"
            />
          )}
        </div>
        {/* Live region: the captain hears when ticks start waiting and when they are sent. */}
        <p
          role="status"
          aria-live="polite"
          className={cn('flex items-center gap-2 text-xs', pending === 0 && 'sr-only')}
        >
          {pending > 0 && (
            <>
              <span className="h-2 w-2 shrink-0 rounded-full bg-ambre" aria-hidden="true" />
              <span
                id="pointage-express-pending"
                className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ambre-ink dark:text-ambre"
              >
                {pending} en attente de synchro
              </span>
              {onSync && (
                <button
                  type="button"
                  onClick={onSync}
                  disabled={isSyncing}
                  className={cn(
                    buttonVariants({ variant: 'admin-secondary', size: 'sm' }),
                    'disabled:opacity-60'
                  )}
                >
                  <ArrowPathIcon
                    className={cn(
                      'h-4 w-4',
                      isSyncing && 'animate-spin motion-reduce:animate-none'
                    )}
                    aria-hidden="true"
                  />
                  {isSyncing ? 'Synchro…' : 'Synchroniser'}
                </button>
              )}
            </>
          )}
        </p>
        <Link
          href="/admin/carre-vert"
          className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}
        >
          Valider au Carré Vert
        </Link>
      </div>
    </div>
  );
}
