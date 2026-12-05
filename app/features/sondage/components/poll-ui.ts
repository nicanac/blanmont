/** Shared copy and classes of the weekend poll page (/sondage) and its pieces. */

export const plural = (n: number): string => (n > 1 ? 's' : '');

export const SHEET_TITLE = 'Votre week-end à vélo';
export const SHEET_NAME = 'Sondage du week-end';
/** One heading style for every question of the poll (slots, group, club questions). */
export const questionHeadingClass =
  'block font-semiwide text-lg font-extrabold uppercase leading-tight text-ink sm:text-xl dark:text-snow';
export const ctaClass =
  'inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-brand px-6 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white shadow-2xs transition-colors hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
