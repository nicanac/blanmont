import React from 'react';
import { cn } from '@/app/utils/cn';

/**
 * Skeleton pieces of the sheet: the parts the server is still surveying.
 * Styles live in globals.css (`.sheet-skeleton`, `.skeleton-*`): flat fills taken from the
 * surface, a survey sweep only when motion is welcome, GrayText in forced colours.
 *
 * Print the real text you already know (titles, dates, labels, links) and use these only
 * for what is still loading, so the placeholder never shows a shape the page will not have.
 */

/**
 * One line of text still loading. Give it the font classes of the real line (`text-sm`,
 * `font-semiwide`, `leading-tight`…) so it takes the same height, and a width (`w-2/3`).
 */
export function SkeletonLine({ className }: { className?: string }): React.ReactElement {
  return <span aria-hidden="true" className={cn('skeleton-line', className)} />;
}

/** A box still loading (input, chip, figure cell): size and radius come from `className`. */
export function SkeletonBlock({ className }: { className?: string }): React.ReactElement {
  return <span aria-hidden="true" className={cn('skeleton-block block', className)} />;
}

/** A map still loading: the territory's contour lines over the flat fill. */
export function SkeletonMap({ className }: { className?: string }): React.ReactElement {
  return (
    <span aria-hidden="true" className={cn('skeleton-map block', className)}>
      <span className="carte-layer carte-relief" />
    </span>
  );
}

/**
 * Area of the page that is still loading: `aria-busy` while it lasts, one hidden sentence
 * for screen readers (the placeholders themselves are `aria-hidden`), and the skeleton tones.
 * Real content inside it (a known date, a download link) stays readable and usable.
 */
export function SkeletonRegion({
  label,
  className,
  children,
}: {
  /** What is loading, read by screen readers: « Chargement des tracés GPS… ». */
  label: string;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div aria-busy="true" className={cn('sheet-skeleton', className)}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
