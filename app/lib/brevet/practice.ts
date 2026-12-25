/**
 * One practice in the browser: its data, the address of the screen on show, and the lock that keeps it away from
 * the real club. Browser only, one per page: a practice page is left by loading another page, never by navigating
 * inside this one, so nothing installed here has to be taken off (docs/brevet.md).
 */
import { resetCartStore } from '@/app/lib/shop/useCart';
import { resetCatalogueCache } from '@/app/lib/shop/useCatalogue';
import { isolateStorage, openDialogsBesideTheCoach } from './browser';
import { setPractice } from './gate';
import { practiceActions } from './practice-actions';
import type { CoachedPractice } from './session';
import type { World } from './world';

/** What would have left the practice: shown to the learner instead. */
export interface Outgoing {
  id: number;
  kind: 'download' | 'site' | 'message' | 'page' | 'print';
  /** File name, site, or number. */
  what: string;
  href: string;
}

export interface PageOnShow {
  url: string;
  world: World;
}

export interface Practice extends CoachedPractice<World> {
  update: (change: (world: World) => World) => void;
  /** The page on show. Its data are read when it opens and on `refresh`, as a real page does, never in between. */
  page: () => PageOnShow;
  go: (href: string, options?: { replace?: boolean }) => void;
  refresh: () => void;
  /** Requests that were stopped because they had no place in the practice. Checked by the end-to-end run. */
  stopped: string[];
}

/** Where a request of a practice page goes: to the server (reading only), or nowhere. */
export function requestAllowed(method: string, url: URL, origin: string, headers: Headers): boolean {
  if (url.protocol === 'blob:' || url.protocol === 'data:') return true;
  if (url.origin !== origin) return method === 'GET'; // the weather forecast
  if (headers.has('next-action')) return false; // a server action the practice does not know
  if (url.pathname.startsWith('/__nextjs')) return true; // the error overlay of `next dev`
  if (url.pathname.startsWith('/api/brevet/') || url.pathname === '/api/logs' || url.pathname.startsWith('/api/feedback')) return true;
  return method === 'GET' || method === 'HEAD';
}

/** What a link leads to, seen from the practice. */
export function readLink(href: string, origin: string, download: boolean): { kind: 'screen'; to: string } | Omit<Outgoing, 'id'> | { kind: 'anchor' } {
  const url = new URL(href, origin);
  if (/^(mailto|tel|sms|webcal|whatsapp):$/.test(url.protocol)) {
    return { kind: 'message', what: decodeURIComponent(url.pathname), href };
  }
  if (url.protocol === 'blob:' || url.protocol === 'data:') return { kind: 'anchor' };
  if (url.origin !== origin) return { kind: 'site', what: url.hostname.replace(/^www\./, ''), href };
  if (url.pathname.startsWith('/api/') || download) {
    const file = url.pathname.includes('/calendar/') ? 'calendrier-cc-blanmont.ics' : 'parcours.gpx';
    return { kind: 'download', what: file, href };
  }
  return { kind: 'screen', to: url.pathname + url.search + url.hash };
}

let current: Practice | null = null;

export function openPractice(start: World, at: string): Practice {
  if (current) return current;
  let world = start;
  let url = window.location.hash.startsWith('#/') ? window.location.hash.slice(1) : at;
  let outgoing: Outgoing[] = [];
  let page: PageOnShow = { url, world };
  const listeners = new Set<() => void>();
  const tell = (): void => listeners.forEach((listener) => listener());

  const update: Practice['update'] = (change) => {
    world = change(world);
    tell();
  };

  // The practice keeps its address in the hash: a reload and the Back button work, the page never changes.
  const realPush = History.prototype.pushState;
  const realReplace = History.prototype.replaceState;
  const go: Practice['go'] = (href, options) => {
    const next = new URL(href, `${window.location.origin}${url}`);
    const target = next.pathname + next.search;
    const samePage = target.split('?')[0] === url.split('?')[0];
    const write = options?.replace || target === url ? realReplace : realPush;
    write.call(window.history, window.history.state, '', `#${target}`);
    url = target;
    page = { url, world };
    if (!samePage) window.scrollTo({ top: 0, behavior: 'instant' });
    tell();
  };
  window.addEventListener('popstate', () => {
    const hash = window.location.hash;
    const back = hash.startsWith('#/') ? hash.slice(1) : at;
    if (back === url) return;
    url = back;
    page = { url, world };
    tell();
  });
  if (!window.location.hash.startsWith('#/')) realReplace.call(window.history, window.history.state, '', `#${at}`);

  const practice: Practice = {
    world: () => world,
    update,
    url: () => url,
    page: () => page,
    go,
    refresh: () => {
      page = { url, world };
      tell();
    },
    outgoing: () => outgoing,
    stopped: [],
    play: (scene) => {
      update(scene.play);
      practice.refresh();
      // The conversation looks for new messages when its tab comes back: this is that signal, sent now.
      document.dispatchEvent(new Event('visibilitychange'));
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  setPractice(practiceActions({ read: practice.world, update }));
  lockBrowser(practice, {
    leaving: (item) => {
      outgoing = [...outgoing, { ...item, id: outgoing.length + 1 }];
      tell();
    },
    // A screen that keeps its filters in the address (`history.replaceState`) writes them in the practice address.
    search: (search) => {
      const next = url.split('?')[0] + search;
      if (next === url) return;
      url = next;
      page = { ...page, url };
      realReplace.call(window.history, window.history.state, '', `#${url}`);
      tell();
    },
  });
  resetCartStore();
  resetCatalogueCache();
  current = practice;
  return practice;
}

function lockBrowser(
  practice: Practice,
  { leaving, search }: { leaving: (item: Omit<Outgoing, 'id'>) => void; search: (search: string) => void }
): void {
  const { origin } = window.location;

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input), window.location.href);
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
    if (url.origin === origin && url.pathname === '/api/equipements') {
      return Response.json(practice.world().equipment);
    }
    const headers = new Headers(init?.headers ?? request?.headers);
    // The router fetches the page behind a link as the pointer comes near: an invented page is not on the server.
    if (url.origin === origin && headers.has('rsc')) return new Response(null, { status: 404 });
    if (requestAllowed(method, url, origin, headers)) return realFetch(input, init);
    practice.stopped.push(`${method} ${url.pathname}`);
    // Loud on purpose: the end-to-end run fails on it (tests/e2e/11-brevet.spec.ts).
    console.error(`Le Brevet: request stopped, ${method} ${url.pathname}`);
    return Response.json({ error: 'Demande arrêtée : elle sort de l’entraînement.' }, { status: 403 });
  };

  const follow = (href: string, download: boolean): boolean => {
    const link = readLink(href, origin, download);
    if (link.kind === 'anchor') return false;
    if (link.kind === 'screen') practice.go(link.to);
    else leaving(link);
    return true;
  };

  // Stopped before React and the router see it, but told to nobody: the menus (Headless UI) only close on a click
  // that is not prevented. The router leaves alone a link that downloads, so the link says so for the time of the click.
  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.closest('[data-brevet-out]')) return;
      const href = link.getAttribute('href') ?? '';
      const downloads = link.hasAttribute('download');
      const inPage = href.startsWith('#');
      if (!inPage && readLink(link.href, origin, downloads).kind === 'anchor') return;
      event.preventDefault();
      let refused = false;
      Object.defineProperty(event, 'defaultPrevented', { configurable: true, get: () => refused });
      event.preventDefault = () => {
        refused = true;
      };
      if (!downloads) link.setAttribute('download', '');
      window.setTimeout(() => {
        if (!downloads) link.removeAttribute('download');
        // The component dealt with the click itself.
        if (refused) return;
        // The hash is the practice address: an in-page anchor only scrolls.
        if (inPage) document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView();
        else follow(link.href, downloads);
      });
    },
    true
  );
  const realOpen = window.open.bind(window);
  window.open = (href, target, features) => (href && follow(String(href), false) ? null : realOpen(href, target, features));

  // The screens may rewrite the query of the address: the page itself keeps its own.
  for (const name of ['pushState', 'replaceState'] as const) {
    const real = window.history[name].bind(window.history);
    window.history[name] = (state, unused, target) => {
      const next = target ? new URL(String(target), window.location.href) : null;
      const byRouter = Boolean((state as { __NA?: boolean } | null)?.__NA);
      if (next && next.pathname === window.location.pathname) {
        if (next.hash && !next.hash.startsWith('#/')) return; // an in-page anchor: the hash is ours
        if (!byRouter) {
          search(next.search);
          return;
        }
      }
      real(state, unused, target);
    };
  }

  openDialogsBesideTheCoach();
  isolateStorage();
}
