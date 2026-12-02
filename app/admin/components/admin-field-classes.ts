/**
 * Class strings of the shared admin form pieces (see AdminFields.tsx). Kept in a module without
 * 'use client' so server components can import them as plain strings.
 */
export const adminInputClass =
  'min-h-11 w-full rounded-md border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 transition-colors focus:border-brand focus:outline-hidden focus:ring-1 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-60 read-only:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3 dark:read-only:bg-night-3';

export const adminLabelClass =
  'mb-1.5 block font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-2 dark:text-snow-2';

export const adminCheckboxClass =
  'h-4 w-4 shrink-0 rounded-xs border-line accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:border-night-line';

/**
 * Multi-line field: grows with its text (CSS field-sizing, Baseline 2026) from about four lines up
 * to 60 % of the screen, then scrolls, so a saved description is readable on load. The `rows`
 * attribute stays the size in browsers without field-sizing.
 */
export const adminTextareaClass =
  adminInputClass.replace('min-h-11 ', '') + ' field-sizing-content min-h-28 max-h-[60vh]';
