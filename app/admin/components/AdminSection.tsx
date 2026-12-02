import React from 'react';
import { cn } from '@/app/utils/cn';
import {
  adminBandClass,
  adminBandTitleClass,
  adminCardClass,
  adminCardTitleClass,
  adminPanelHeadClass,
  adminPanelSubtitleClass,
} from './admin-ui';

/** Heading class of every admin card title, for headings that cannot use <AdminSection> (a server page, a custom card). */
export const ADMIN_SECTION_HEADING = adminCardTitleClass;

export interface AdminSectionProps {
  title: string;
  description?: React.ReactNode;
  /** Controls aligned with the heading (an « Ajouter » button, a count, a « Voir tout » link). */
  aside?: React.ReactNode;
  /**
   * `band`: the main working surface of the page (ink top rule, white sheet, wide title).
   * `card` (default): a secondary block (hairline frame on paper).
   * `plain`: only the heading row above the content, for a group nested in a band or card.
   */
  tone?: 'band' | 'card' | 'plain';
  /** Drops the inner padding so a table or a ledger can run to the frame. */
  flush?: boolean;
  id?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Section of an admin page, cut like the dashboard blocks: a heading row (uppercase title, one
 * line of description, links or a badge on the right) over a hairline, the content below.
 */
export default function AdminSection({
  title,
  description,
  aside,
  tone = 'card',
  flush = false,
  id,
  className,
  children,
}: AdminSectionProps): React.ReactElement {
  const headingId = id ? `${id}-title` : undefined;
  const pad = tone === 'band' ? 'p-5 sm:p-6' : 'p-5';
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        tone === 'band' && adminBandClass,
        tone === 'card' && adminCardClass,
        tone !== 'plain' && !flush && pad,
        flush && 'overflow-hidden',
        className
      )}
    >
      {/* Flush: the heading row keeps the padding the section drops, the content runs to the frame. */}
      <div className={cn(adminPanelHeadClass, flush ? 'px-5 py-4' : 'mb-4')}>
        <div className="min-w-0">
          <h2 id={headingId} className={tone === 'band' ? adminBandTitleClass : adminCardTitleClass}>
            {title}
          </h2>
          {description && (
            <p className={cn(adminPanelSubtitleClass, 'max-w-[72ch] leading-relaxed')}>{description}</p>
          )}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
