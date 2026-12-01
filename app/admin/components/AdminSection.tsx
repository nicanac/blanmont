import React from 'react';
import { cn } from '@/app/utils/cn';

/** Heading class of every admin section title, for headings that cannot use <AdminSection> (a server page, a custom card). */
export const ADMIN_SECTION_HEADING =
  'font-semiwide text-base font-bold tracking-tight text-ink dark:text-snow';

export interface AdminSectionProps {
  title: string;
  description?: React.ReactNode;
  /** Controls aligned with the heading (an « Ajouter » button, a count). */
  aside?: React.ReactNode;
  /** `card` draws the neatline panel; `plain` only prints the heading above the content. */
  tone?: 'card' | 'plain';
  id?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Section of an admin form or detail page: one semiwide h2, optional description, content below.
 * No icon tile, no numbering, no caps: the same heading on every admin page.
 */
export default function AdminSection({
  title,
  description,
  aside,
  tone = 'card',
  id,
  className,
  children,
}: AdminSectionProps): React.ReactElement {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        tone === 'card' &&
          'rounded-md border border-line bg-white p-5 dark:border-night-line dark:bg-night-2 sm:p-6',
        className
      )}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id={headingId}
            className={ADMIN_SECTION_HEADING}
          >
            {title}
          </h2>
          {description && (
            <p className="mt-1 max-w-[62ch] text-sm leading-relaxed text-ink-3 dark:text-snow-3">
              {description}
            </p>
          )}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
