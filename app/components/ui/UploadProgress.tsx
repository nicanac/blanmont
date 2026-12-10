'use client';

import { Progress } from '@animate-ui/react/primitives/base-ui/progress';
import { useReducedMotion } from 'motion/react';
import { cn } from '@/app/utils/cn';

interface UploadProgressProps {
  /** null means the server is processing; never invent a completion percentage. */
  value: number | null;
  label: string;
  className?: string;
}

export function UploadProgress({
  value,
  label,
  className,
}: UploadProgressProps): React.ReactElement {
  const reducedMotion = useReducedMotion();
  const transition = reducedMotion ? { duration: 0 } : undefined;

  return (
    <Progress.Root
      value={value}
      locale="fr-BE"
      getAriaValueText={(formatted, current) => (current === null ? label : formatted)}
      className={cn('w-full space-y-2', className)}
    >
      <div className="flex items-center justify-between gap-3 text-xs font-semibold text-ink-2 dark:text-snow-2">
        <Progress.Label>{label}</Progress.Label>
        {value !== null && (
          <Progress.Value transition={transition} className="shrink-0 tabular-nums" />
        )}
      </div>
      <Progress.Track className="h-2 overflow-hidden rounded-sm bg-line dark:bg-night-line-strong">
        <Progress.Indicator
          transition={transition}
          className="h-full bg-brand data-[indeterminate]:w-full data-[indeterminate]:animate-pulse motion-reduce:animate-none"
        />
      </Progress.Track>
      <span role="status" className="sr-only">
        {label}
      </span>
    </Progress.Root>
  );
}
