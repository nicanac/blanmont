'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowsRightLeftIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';

/**
 * Holds something wider than the screen, usually a table on a phone. Only while it really overflows:
 * the keyboard can reach it (arrows scroll it), it has a name for screen readers, and a line under it
 * says there is more on the side. When everything fits it is a plain block.
 */
export default function ScrollArea({
  label,
  hint = true,
  className,
  children,
}: {
  /** What scrolls, for screen readers (« Comparatif des parcours »). */
  label: string;
  /** The « Faites défiler » line under the area. */
  hint?: boolean;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  const measure = useCallback((): void => {
    const el = ref.current;
    if (el) setOverflows(el.scrollWidth > el.clientWidth + 1);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure]);

  return (
    <>
      <div
        ref={ref}
        {...(overflows ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}
        // Positioned: visually hidden text inside a cell is absolute, and would widen the page.
        className={cn(
          'relative overflow-x-auto [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
          className
        )}
      >
        {children}
      </div>
      {hint && overflows && (
        <p aria-hidden="true" className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-3 dark:text-snow-3">
          <ArrowsRightLeftIcon className="size-3.5" />
          Faites défiler pour voir la suite
        </p>
      )}
    </>
  );
}
