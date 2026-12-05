'use client';

import React from 'react';
import Link from 'next/link';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { adminBandClass } from '../../components/admin-ui';

/** Sticky summary bar: sticks inside the content column (never over the sidebar), hairline only. */
export default function StickySummaryBar({ present, total }: { present: number; total: number }): React.ReactElement {
  return (
    <div className={cn(adminBandClass, 'sticky bottom-0 z-30 px-4 py-3')}>
      <div className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-2 text-xs">
          <span className="h-2 w-2 shrink-0 rounded-full bg-vert" aria-hidden="true" />
          <span className="font-narrow font-bold uppercase tracking-wider tabular-nums text-ink dark:text-snow">
            {present} au départ ({Math.round((present / (total || 1)) * 100)}%)
          </span>
        </p>
        <Link href="/admin/carre-vert" className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
          Valider au Carré Vert
        </Link>
      </div>
    </div>
  );
}
