'use client';

import React, { useEffect, useRef } from 'react';
import { cn } from '@/app/utils/cn';

/** A sheet laid over the practice for what is not done in the site itself: the start, the questions, the stamp. */
export function Stage({
  label,
  children,
  map,
  wide = false,
  inline = false,
}: {
  label: string;
  children: React.ReactNode;
  /** Printed on the left of the sheet (computer) or at its top (phone). */
  map?: React.ReactNode;
  wide?: boolean;
  /** The sheet is the page itself: nothing is under it. */
  inline?: boolean;
}): React.ReactElement {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (inline) return;
    ref.current?.focus({ preventScroll: true });
    // The page under the sheet stays where it is.
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = overflow;
    };
  }, [inline]);
  const sheet = (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      className={cn(
        'relative w-full border border-ink bg-white text-ink outline-none dark:border-night-line-strong dark:bg-night-2 dark:text-snow',
        !inline && 'brevet-sheet-in shadow-2xl',
        map ? 'grid max-w-5xl lg:grid-cols-[1.05fr_1fr]' : wide ? 'max-w-3xl' : 'max-w-xl'
      )}
    >
      {map && (
        <div className="relative h-44 border-b border-line sm:h-56 lg:h-auto lg:min-h-[32rem] lg:border-b-0 lg:border-r dark:border-night-line">{map}</div>
      )}
      <div className="min-w-0 self-center p-5 sm:p-8 lg:p-10">{children}</div>
    </section>
  );
  if (inline) return sheet;
  return (
    <div data-brevet-coach data-lenis-prevent className="fixed inset-0 z-[75] overflow-y-auto overscroll-contain bg-night/80">
      <div className="flex min-h-full items-center justify-center p-3 sm:p-6">{sheet}</div>
    </div>
  );
}

export const stageTitle = 'font-wide text-[clamp(1.5rem,4.2vw,2.35rem)] font-extrabold uppercase leading-[0.98] tracking-[-0.01em] text-balance';
