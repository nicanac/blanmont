import React from 'react';
import { buttonVariants } from '@/app/components/ui/Button';

interface Props {
  failed: boolean;
  onRetry: () => void;
}

/** Shown in place of the figures while they load, or when the journal cannot be read. */
export default function JournalFiguresStatus({ failed, onRetry }: Props): React.ReactElement {
  if (!failed) {
    return (
      <p
        role="status"
        className="rounded-lg border border-line p-8 text-center text-sm text-ink-3 dark:border-night-line dark:text-snow-3"
      >
        Calcul des chiffres sur toute la période…
      </p>
    );
  }
  return (
    <div
      role="alert"
      className="space-y-3 rounded-lg border border-line p-8 text-center text-sm text-ink dark:border-night-line dark:text-snow"
    >
      <p>Le journal n’a pas pu être lu : aucun chiffre n’est affiché.</p>
      <button
        type="button"
        onClick={onRetry}
        className={buttonVariants({ variant: 'admin-secondary' })}
      >
        Réessayer
      </button>
    </div>
  );
}
