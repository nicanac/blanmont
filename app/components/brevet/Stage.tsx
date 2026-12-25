'use client';

import React, { useEffect, useRef } from 'react';
import { cn } from '@/app/utils/cn';

/** A sheet laid over the practice for what is not done in the site itself: the start, the questions, the stamp. */
export function Stage({
  label,
  children,
  map,
  wide = false,
}: {
  label: string;
  children: React.ReactNode;
  /** Printed on the left of the sheet (computer) or at its top (phone). */
  map?: React.ReactNode;
  wide?: boolean;
}): React.ReactElement {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    // The page under the sheet stays where it is.
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = overflow;
    };
  }, []);
  return (
    <div data-brevet-coach data-lenis-prevent className="fixed inset-0 z-[75] overflow-y-auto overscroll-contain bg-night/80">
      <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
        <section
          ref={ref}
          tabIndex={-1}
          aria-label={label}
          className={cn(
            'brevet-sheet-in relative w-full border border-ink bg-white text-ink shadow-2xl outline-none dark:border-night-line-strong dark:bg-night-2 dark:text-snow',
            map ? 'grid max-w-5xl lg:grid-cols-[1.05fr_1fr]' : wide ? 'max-w-3xl' : 'max-w-xl'
          )}
        >
          {map && (
            <div className="relative h-44 border-b border-line sm:h-56 lg:h-auto lg:min-h-[32rem] lg:border-b-0 lg:border-r dark:border-night-line">
              {map}
            </div>
          )}
          <div className="min-w-0 self-center p-5 sm:p-8 lg:p-10">{children}</div>
        </section>
      </div>
    </div>
  );
}

export const stageTitle = 'font-wide text-[clamp(1.5rem,4.2vw,2.35rem)] font-extrabold uppercase leading-[0.98] tracking-[-0.01em] text-balance';
