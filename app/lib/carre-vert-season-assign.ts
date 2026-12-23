/**
 * The season import's constants, kept apart from carre-vert-season-import (which pulls in
 * Firebase) so the browser can import them.
 */

/**
 * First season the website keeps itself: from here on, only what is ticked on the website counts,
 * so no spreadsheet may replace it. The season import serves the older seasons only.
 */
export const FIRST_WEBSITE_SEASON = 2026;

/** What the admin decides for a season-sheet row that matches no member. */
export const ASSIGN_CREATE = '__create__';
export const ASSIGN_SKIP = '__skip__';
