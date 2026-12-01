import React from 'react';
import { cn } from '@/app/utils/cn';

export interface FilterPillProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  /** The filter currently applied. */
  active: boolean;
}

/**
 * Round filter pill (44 px touch target) shared by /blog and /securite so every category
 * filter of the site reads the same. Exposes its state through aria-pressed.
 */
export default function FilterPill({
  active,
  className,
  children,
  ...props
}: FilterPillProps): React.ReactElement {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'min-h-[44px] inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors focus-visible:ring-2 focus-visible:ring-brand focus:outline-hidden',
        active
          ? 'bg-ink dark:bg-white text-white dark:text-ink'
          : 'bg-paper-2 dark:bg-night-3 text-ink-3 dark:text-snow-3 hover:bg-line dark:hover:bg-night-line hover:text-ink dark:hover:text-white',
        className
      )}
      {...props}
    >
      <span>{children}</span>
    </button>
  );
}
