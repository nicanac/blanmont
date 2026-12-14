import React from 'react';
import Link from 'next/link';
import { cn } from '@/app/utils/cn';
import { HeartLineMark, type HeartLineMarkProps } from './HeartLineMark';

interface WordmarkProps {
  className?: string;
  size?: 'md' | 'lg';
  withSubline?: boolean;
  onDark?: boolean;
  variant?: HeartLineMarkProps['variant'];
  /** Where the mark leads: the home page, or « Mon tableau » inside the installed app. */
  href?: '/' | '/mon-tableau';
}

/**
 * Club wordmark: the heart line (cardiac rhythm & peloton passion)
 * set beside BLANMONT in expanded map capitals.
 */
export function Wordmark({
  className,
  size = 'md',
  withSubline = true,
  onDark = false,
  variant = 'pulse-heart',
  href = '/',
}: WordmarkProps): React.ReactElement {
  return (
    <Link
      href={href}
      className={cn(
        'group inline-flex items-center gap-2.5 rounded-sm focus-visible:outline-offset-4',
        className
      )}
    >
      <HeartLineMark
        variant={variant}
        className={cn(
          'shrink-0 text-brand-vif transition-transform duration-300 ease-(--ease-stamp) group-hover:-translate-y-0.5 group-hover:scale-105',
          size === 'lg' ? 'size-7' : 'size-[1.15rem]'
        )}
      />
      <span
        className={cn(
          'min-w-0 truncate font-wide font-extrabold uppercase leading-none tracking-[0.03em]',
          // md scales down on narrow or text-zoomed phones so the header never overflows
          size === 'lg' ? 'text-3xl' : 'text-[clamp(0.8125rem,4.3vw,1.05rem)]',
          onDark ? 'text-snow' : 'text-ink dark:text-snow'
        )}
      >
        Blanmont
      </span>
      {withSubline && (
        <span
          className={cn(
            'hidden shrink-0 border-l pl-2.5 font-narrow text-legend font-semibold uppercase leading-[1.2] tracking-[0.1em] md:block',
            onDark
              ? 'border-night-line text-snow-3'
              : 'border-line text-ink-3 dark:border-night-line dark:text-snow-3'
          )}
        >
          {/* The spaces keep the words apart in the link's accessible name. */}
          {' '}Cyclo Club{' '}
          <br />
          Saint-Martin
        </span>
      )}
      {/* Named by its visible text (WCAG 2.5.3) plus where it leads. */}
      <span className="sr-only">, {href === '/' ? 'accueil' : 'mon tableau'}</span>
    </Link>
  );
}

export default Wordmark;
