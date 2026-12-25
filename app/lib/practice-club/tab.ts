/**
 * The browser side of a back-office practice (docs/brevet.md): decides once, when the page loads, whether this tab shows
 * the invented club, and then says so with every request. Same rule as proxy.ts: a back-office page opened as a whole
 * page while the pass is there. Light on purpose: it is loaded with every page, before anything asks for data.
 */
import { isolateStorage, openDialogsBesideTheCoach } from '@/app/lib/brevet/browser';
import { COMMITTEE_API, isCommitteeCoursePath } from '@/app/lib/brevet/paths';

const TAB_HEADER = 'x-ccb-practice-tab';
/** Readable twin of the pass, which outlives it a little: a late request is then refused, never sent to the real club. */
export const PRACTICE_ON_COOKIE = 'ccb_practice_on';

/** Told to the window when a request may have changed the club: the coach then looks again at once. */
export const CLUB_CHANGED = 'ccb:club-changed';

export const isBackOffice = (path: string): boolean => (path === '/admin' || path.startsWith('/admin/')) && !isCommitteeCoursePath(path);
const onCookie = (): string | null => new RegExp(`(?:^|; )${PRACTICE_ON_COOKIE}=([a-z0-9-]+)`).exec(document.cookie)?.[1] ?? null;

/** Address this document was loaded from: moving inside the site does not change it. */
function loadedPath(): string {
  const entry = performance.getEntriesByType?.('navigation')[0];
  try {
    return new URL(entry?.name ?? window.location.href).pathname;
  } catch {
    return window.location.pathname;
  }
}

type Tab = typeof window & { __ccbPractice?: { run: string | null } };

/** The practice club this tab shows, or null. */
export function practiceRun(): string | null {
  if (typeof window === 'undefined') return null;
  const tab = window as Tab;
  if (!tab.__ccbPractice) {
    const run = isBackOffice(loadedPath()) ? onCookie() : null;
    tab.__ccbPractice = { run };
    if (run) sayPractice(run);
  }
  return tab.__ccbPractice.run;
}

/** True when a practice is open in this browser while this tab, loaded elsewhere, came to the back office from inside the site. */
export const missesPractice = (): boolean => practiceRun() === null && onCookie() !== null;

function sayPractice(run: string): void {
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input), window.location.href);
    // The course itself (stamps, start, end) belongs to the real officer.
    if (url.origin !== window.location.origin || url.pathname.startsWith('/api/brevet/')) return realFetch(input, init);
    const headers = new Headers(init?.headers ?? request?.headers);
    // A public page fetched ahead of a click: the site has no page for an invented article, and the click never opens it.
    if (headers.has('next-router-prefetch') && !isBackOffice(url.pathname)) return Promise.resolve(new Response(null, { status: 404 }));
    headers.set(TAB_HEADER, run);
    const answer = realFetch(input, { ...init, headers });
    if ((init?.method ?? request?.method ?? 'GET').toUpperCase() !== 'GET') {
      const tell = (): boolean => window.dispatchEvent(new Event(CLUB_CHANGED));
      answer.then(tell, tell);
    }
    return answer;
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function practiceOpen(this: XMLHttpRequest, ...args: unknown[]) {
    (open as (...a: unknown[]) => void).apply(this, args);
    if (new URL(String(args[1]), window.location.href).origin === window.location.origin) this.setRequestHeader(TAB_HEADER, run);
  } as typeof XMLHttpRequest.prototype.open;
  // Out of the back office the site is the real one again: that page is loaded whole, and this tab leaves the practice.
  for (const name of ['pushState', 'replaceState'] as const) {
    const real = window.history[name].bind(window.history);
    window.history[name] = (state, unused, target) => {
      const next = target ? new URL(String(target), window.location.href) : null;
      if (next && next.origin === window.location.origin && !isBackOffice(next.pathname)) window.location.assign(next.href);
      else real(state, unused, target);
    };
  }
  openDialogsBesideTheCoach();
  // The filters, the drafts and the folded menus of the real back office stay as they were.
  isolateStorage();
  // The activity journal of the club does not count what happens in a practice.
  navigator.sendBeacon = () => true;
  // A page brought back by « Précédent » after the end of the practice is asked again.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) window.location.reload();
  });
}

/** Closes the practice, then loads `to` as a whole page, on the real club again. */
export async function leavePractice(to: string): Promise<void> {
  await fetch(COMMITTEE_API, { method: 'DELETE' }).catch(() => undefined);
  document.cookie = `${PRACTICE_ON_COOKIE}=; Max-Age=0; path=/`;
  window.location.assign(to);
}
