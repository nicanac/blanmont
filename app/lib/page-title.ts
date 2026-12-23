import type { Metadata } from 'next';

/** How every page title ends in the browser tab. */
export const TITLE_TEMPLATE = '%s | CC Saint-Martin Blanmont';

/**
 * Tab title of a folder whose page is a client component, set from its `layout.tsx`. The template is
 * repeated because a plain string there would take it away from the pages below.
 */
export function layoutTitle(title: string): Metadata {
  return { title: { default: title, template: TITLE_TEMPLATE } };
}

/** Same, for a back-office page (« Membres du Club · Admin »). */
export function adminLayoutTitle(title: string): Metadata {
  return layoutTitle(`${title} · Admin`);
}
