'use client';

import React, { useState } from 'react';
import { buttonVariants } from '@/app/components/ui/Button';
import { formatNumber } from '@/app/utils/format';

/** « 400 événements sur 3 120 », and the button that brings the older ones. Nothing when all are there. */
export default function LoadMoreLogs({
  loaded,
  total,
  onLoadMore,
}: {
  loaded: number;
  total?: number;
  onLoadMore?: () => Promise<void>;
}): React.ReactElement | null {
  const [isLoading, setIsLoading] = useState(false);
  if (total === undefined || !onLoadMore || loaded >= total) return null;

  const load = async (): Promise<void> => {
    setIsLoading(true);
    try {
      await onLoadMore();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs text-ink-2 dark:text-snow-2">
      <p className="tabular-nums">
        Les {formatNumber(loaded)} événements les plus récents, sur {formatNumber(total)}.
      </p>
      <button
        type="button"
        onClick={load}
        disabled={isLoading}
        className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
      >
        {isLoading ? 'Chargement…' : 'Charger les plus anciens'}
      </button>
    </div>
  );
}
