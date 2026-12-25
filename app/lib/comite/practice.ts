/**
 * The browser end of a back-office practice: what the coach sees of the invented club, which lives on the server, and
 * what would have left the site. The screens are the real ones and talk to the server themselves (docs/brevet.md).
 */
import type { Outgoing } from '@/app/lib/brevet/practice';
import { STORAGE_PREFIX, COMMITTEE_API } from '@/app/lib/brevet/paths';
import { forgetPracticeStorage } from '@/app/lib/brevet/browser';
import type { CoachedPractice, SavedRun } from '@/app/lib/brevet/session';
import { CLUB_CHANGED, isBackOffice } from '@/app/lib/practice-club/tab';
import type { Club } from './club';

const LOOK_MS = 900;

export interface ClubPractice extends CoachedPractice<Club> {
  course: string;
  /** True once the server says that the club is closed. */
  isOver: () => boolean;
  close: () => void;
}

interface Answer {
  course: string;
  version: number;
  tree: Club;
}

/** Reads the club; null when it is closed, 'same' when nothing changed since `version`. */
async function look(run: string, version: number): Promise<Answer | 'same' | null> {
  const res = await fetch(`${COMMITTEE_API}?run=${run}&since=${version}`, { cache: 'no-store' });
  if (res.status === 204) return 'same';
  if (res.status === 410) return null;
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as Answer;
}

/** What a link that leaves the back office leads to; null for one that stays. */
export function leavingLink(link: Pick<HTMLAnchorElement, 'href' | 'download'>, origin: string): Omit<Outgoing, 'id'> | null {
  const url = new URL(link.href, origin);
  if (link.download || url.protocol === 'blob:') return { kind: 'download', what: link.download || 'fichier', href: link.href };
  if (url.protocol === 'mailto:' || url.protocol === 'tel:') return { kind: 'message', what: decodeURIComponent(url.pathname), href: link.href };
  if (url.origin !== origin) return { kind: 'site', what: url.hostname.replace(/^www\./, ''), href: link.href };
  return isBackOffice(url.pathname) ? null : { kind: 'page', what: url.pathname, href: link.href };
}

export async function openClubPractice(run: string, router: { push: (href: string) => void; refresh: () => void }): Promise<ClubPractice | null> {
  const first = await look(run, 0);
  if (!first || first === 'same') return null;
  let { tree, version } = first;
  let over = false;
  let outgoing: readonly Outgoing[] = [];
  const listeners = new Set<() => void>();
  const tell = (): void => listeners.forEach((listener) => listener());

  let looking = false;
  let again = false;
  const update = async (): Promise<void> => {
    // Asked while an answer was on its way: that answer may be from before the change.
    if (looking) again = true;
    if (looking || over) return;
    looking = true;
    again = false;
    try {
      const next = await look(run, version);
      if (next === null) over = true;
      else if (next !== 'same') ({ tree, version } = next);
      if (next !== 'same') tell();
    } catch {
      // No network for a moment: the next look will tell.
    } finally {
      looking = false;
      if (again) void update();
    }
  };
  const timer = window.setInterval(() => document.visibilityState === 'visible' && void update(), LOOK_MS);
  const soon = (): void => void window.setTimeout(() => void update(), 40);
  window.addEventListener(CLUB_CHANGED, soon);

  const leaving = (item: Omit<Outgoing, 'id'>): void => {
    outgoing = [...outgoing, { ...item, id: outgoing.length + 1 }];
    tell();
  };
  const stop = lockLinks(leaving, router.push);

  return {
    course: first.course,
    world: () => tree,
    url: () => window.location.pathname + window.location.search,
    go: router.push,
    outgoing: () => outgoing,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    play: (_scene, step) => {
      void fetch(COMMITTEE_API, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ step }) })
        .then(update)
        .then(() => {
          router.refresh();
          document.dispatchEvent(new Event('visibilitychange'));
        });
    },
    isOver: () => over,
    close: () => {
      window.clearInterval(timer);
      window.removeEventListener(CLUB_CHANGED, soon);
      stop();
    },
  };
}

/** A message, another site or a public page: said instead of opened. A file of the invented club does arrive. */
function lockLinks(leaving: (item: Omit<Outgoing, 'id'>) => void, push: (href: string) => void): () => void {
  const { origin } = window.location;
  const onClick = (event: MouseEvent): void => {
    const link = (event.target as Element | null)?.closest?.('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.closest('[data-brevet-out], [data-brevet-coach]')) return;
    if ((link.getAttribute('href') ?? '').startsWith('#')) return;
    const item = leavingLink(link, origin);
    if (item) {
      // `click()` below already told a file asked by the code of the page.
      if (item.kind !== 'download') event.preventDefault();
      else if (!event.isTrusted) return;
      leaving(item);
    } else if (link.target === '_blank') {
      event.preventDefault();
      push(link.href.slice(origin.length));
    }
  };
  document.addEventListener('click', onClick, true);
  const real = { open: window.open, print: window.print, click: HTMLAnchorElement.prototype.click };
  window.open = (href) => {
    const link = Object.assign(document.createElement('a'), { href: String(href ?? '') });
    const item = leavingLink(link, origin);
    if (item) leaving(item);
    else push(link.href.slice(origin.length));
    return null;
  };
  window.print = () => leaving({ kind: 'print', what: document.title, href: window.location.href });
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) leaving({ kind: 'download', what: this.download, href: this.href });
    real.click.call(this);
  };
  return () => {
    document.removeEventListener('click', onClick, true);
    window.open = real.open;
    window.print = real.print;
    HTMLAnchorElement.prototype.click = real.click;
  };
}

/* The run of this tab */

const KEY = `${STORAGE_PREFIX}session:comite`;
interface TabRun {
  run: string;
  saved?: SavedRun<Club>;
}

/** What this tab was doing in the club `run`: null for a tab that did not start it, `{}` when it just did. */
export function tabRunOf(run: string): { saved?: SavedRun<Club> } | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as TabRun | null;
    return kept?.run === run ? kept : null;
  } catch {
    return null;
  }
}
export function keepTabRun(run: string, saved?: SavedRun<Club>): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ run, saved }));
  } catch {
    // Full or refused: a reload then asks what to do.
  }
}

/** Opens a club for this course and loads its first page. Resolves to what went wrong, or never. */
export async function depart(course: string): Promise<string> {
  try {
    const res = await fetch(COMMITTEE_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ course }) });
    const body = (await res.json()) as { run?: string; start?: string; error?: string };
    if (!res.ok || !body.run || !body.start) return body.error ?? 'Le départ n’a pas pu être donné. Réessayez.';
    forgetPracticeStorage();
    keepTabRun(body.run);
    // The menu with its names: easier to follow than its icons alone.
    localStorage.setItem(`${STORAGE_PREFIX}app:cc_admin_sidebar_collapsed`, 'false');
    window.location.assign(body.start);
    return await new Promise<never>(() => {});
  } catch {
    return 'Pas de connexion pour le moment. Réessayez.';
  }
}
