/**
 * Class strings of the back-office « Quartier Général » grammar (Dashboard V2), shared by every
 * admin page so a list, a form and the dashboard read as the same sheet. Plain strings in a module
 * without 'use client', so server components can import them too.
 *
 * Two panel kinds, as on the dashboard:
 * - band: the main working surface of a page (ink top rule, white sheet), one or two per page;
 * - card: secondary blocks (hairline frame on paper): side figures, settings groups, help.
 */

/** Main working surface: 2px ink rule on top, hairline sides, white sheet. */
export const adminBandClass =
  'border-t-2 border-ink border-x border-b border-x-line border-b-line bg-white dark:border-snow-2 dark:border-x-night-line dark:border-b-night-line dark:bg-night-2';

/** Secondary block: hairline frame on paper. */
export const adminCardClass =
  'rounded-md border border-line bg-paper dark:border-night-line dark:bg-night-2';

/** Inset strip inside a band or card (logistics, figures, a nested group of fields). */
export const adminInsetClass =
  'rounded-md border border-line bg-paper-2 dark:border-night-line dark:bg-night';

/** Heading row of a band or card: title on the left, links or a badge on the right, hairline below. */
export const adminPanelHeadClass =
  'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-3 dark:border-night-line';

/** Band title (wide, uppercase). */
export const adminBandTitleClass =
  'font-wide text-base font-extrabold uppercase tracking-tight text-ink dark:text-snow';

/** Card title (semiwide, small caps feel). */
export const adminCardTitleClass =
  'font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow';

/** One line under a band or card title. */
export const adminPanelSubtitleClass = 'mt-0.5 text-xs text-ink-3 dark:text-snow-3';

/** Small caps label above a value or a group of rows (« Lieu de départ », « Rituels & sorties »). */
export const adminEyebrowClass =
  'font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3';

/** The one route-red text link of a block (« Voir tout », « Modifier »). */
export const adminTextLinkClass =
  'inline-flex items-center gap-1 font-narrow text-xs font-bold uppercase tracking-wider text-brand-strong hover:underline dark:text-brand-soft';

/** Quiet text link beside the red one. */
export const adminQuietLinkClass =
  'inline-flex min-h-6 items-center gap-1 font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 hover:text-ink hover:underline dark:text-snow-3 dark:hover:text-snow';

/** Ledger: rows separated by hairlines, no card per row. */
export const adminLedgerClass = 'divide-y divide-line dark:divide-night-line';

/** Table pieces (dashboard « Derniers articles » table). */
export const adminTableFrameClass = 'overflow-x-auto';
export const adminTableClass = 'min-w-full divide-y divide-line dark:divide-night-line';
export const adminTheadClass = 'bg-paper-2 dark:bg-night';
export const adminThClass =
  'px-5 py-2.5 text-left font-narrow text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3';
export const adminTbodyClass =
  'divide-y divide-line bg-paper text-xs dark:divide-night-line dark:bg-night-2';
export const adminRowClass = 'transition-colors hover:bg-paper-2 dark:hover:bg-night-3';
export const adminTdClass = 'px-5 py-3';

/** Figure row: term in small caps, value in semiwide tabular figures (command bar, side cards). */
export const adminStatTermClass =
  'font-narrow font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3';
export const adminStatValueClass =
  'font-semiwide font-bold tabular-nums text-ink dark:text-snow';

/** Sheet coordinates printed in the command bar margin. */
export const ADMIN_SHEET_COORDINATES = '50°37′23″ N · 4°38′32″ E';
