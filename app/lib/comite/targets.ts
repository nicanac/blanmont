/** Ways to say where, in the back office. The menu is folded by group, and behind a button on a phone. */
import { navigationGroups } from '@/app/admin/components/admin-nav';
import { click, css, type Action, type Target } from '@/app/lib/brevet/steps';
import type { C, Club } from './club';

export type T = Target<Club>;
export type A = Action<Club>;

const NAV = '[role="navigation"][aria-label="Sections de l’administration"]';
export const NAV_LINKS = `${NAV} a[href]`;
export const OPEN_NAV: T = { css: 'header button[title="Ouvrir la navigation"]', opens: true };

export const FOLDED_GROUP: T = { css: `${NAV} button[aria-expanded="false"]`, opens: true };

/** An entry of the menu, under the title of its group. */
export function section(name: string): T[] {
  const group = navigationGroups.find((g) => g.items.some((item) => item.name === name));
  return [{ name, among: NAV_LINKS }, ...(group ? [{ name: group.title, among: FOLDED_GROUP.css, opens: true }] : []), OPEN_NAV];
}
/** Opens a page from the menu. */
export const openSection = (name: string, path: string): A => click<Club>(section(name), (c) => c.path === path);

/** A button or a link of the page itself, never of the menu or the top bar. */
export const PAGE = '.admin-page';
export const onPage = (name: T['name'], among = 'button, a[href], [role="tab"], label, summary'): T => ({
  name,
  among: among
    .split(',')
    .map((part) => `${PAGE} ${part.trim()}`)
    .join(', '),
});
/** The same inside the open window. */
export const inDialog = (name: T['name'], among = 'button, a[href], label'): T => ({
  name,
  among: among
    .split(',')
    .map((part) => `[role="dialog"] ${part.trim()}, dialog[open] ${part.trim()}`)
    .join(', '),
});
export const at = (selector: string, name?: T['name']): T => css<Club>(selector, name);
export const onScreen = (path: string) => (c: C): boolean => c.path === path;
