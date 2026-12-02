import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/**
 * public/sw.js (docs/pwa.md) run in a sandbox with fake Cache Storage and network.
 * The worker must only ever change what a failed page navigation shows: every other request,
 * and every navigation that reaches the network, behaves as without a worker.
 */

const ORIGIN = 'https://cc-blanmont.be';
const SOURCE = fs.readFileSync(path.resolve(__dirname, '../../public/sw.js'), 'utf8');

type Listener = (event: unknown) => void;

/** Request whose relative URLs resolve against the worker's origin, like in a real worker. */
class WorkerRequest extends Request {
  constructor(input: string, init?: RequestInit) {
    super(new URL(input, ORIGIN), init);
  }
}

function loadWorker(network: (request: Request | { url: string }) => Promise<Response>) {
  const listeners: Record<string, Listener> = {};
  const store = new Map<string, Map<string, Response>>();
  const fetchSpy = vi.fn(network);
  const cachesFake = {
    open: vi.fn(async (name: string) => {
      if (!store.has(name)) store.set(name, new Map());
      const entries = store.get(name)!;
      return {
        addAll: async (requests: Request[]) => {
          for (const request of requests) {
            const response = await fetchSpy(request);
            if (!response.ok) throw new TypeError(`Request failed: ${request.url}`);
            entries.set(new URL(request.url).pathname, response);
          }
        },
      };
    }),
    keys: vi.fn(async () => [...store.keys()]),
    delete: vi.fn(async (name: string) => store.delete(name)),
    match: vi.fn(async (url: string, options?: { cacheName?: string }) =>
      options?.cacheName ? store.get(options.cacheName)?.get(url) : undefined,
    ),
  };
  const self = {
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    location: new URL(`${ORIGIN}/sw.js`),
    skipWaiting: vi.fn(async () => {}),
    registration: { navigationPreload: { enable: vi.fn(async () => {}) } },
  };
  vm.runInNewContext(SOURCE, { self, caches: cachesFake, fetch: fetchSpy, Request: WorkerRequest, Response, URL });
  return { listeners, store, self, caches: cachesFake, fetch: fetchSpy };
}

/** Runs a lifecycle event and waits for what it passed to waitUntil(). */
async function lifecycle(listener: Listener): Promise<void> {
  const pending: Promise<unknown>[] = [];
  listener({ waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
  await Promise.all(pending);
}

function fetchEvent(
  url: string,
  { mode = 'navigate', method = 'GET', preloadResponse = Promise.resolve(undefined) }: {
    mode?: string;
    method?: string;
    preloadResponse?: Promise<Response | undefined>;
  } = {},
) {
  let responded: Promise<Response> | undefined;
  const event = {
    request: { url, mode, method },
    preloadResponse,
    respondWith: (response: Promise<Response>) => {
      responded = response;
    },
  };
  return { event, response: () => responded };
}

const page = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/html' } });
const offlineNetwork = async () => {
  throw new TypeError('Failed to fetch');
};

/** A worker installed while online, then running with `network`. */
async function installedWorker(network: (request: Request | { url: string }) => Promise<Response>) {
  let online = true;
  const worker = loadWorker((request) => (online ? Promise.resolve(page(`<p>${request.url}</p>`)) : network(request)));
  await lifecycle(worker.listeners.install);
  await lifecycle(worker.listeners.activate);
  online = false;
  worker.fetch.mockClear();
  return worker;
}

describe('public/sw.js install and activate', () => {
  it('stores only the offline page, bypassing the HTTP cache, then takes over', async () => {
    const worker = loadWorker(async () => page('ok'));
    await lifecycle(worker.listeners.install);
    expect([...worker.store.keys()]).toEqual(['blanmont-offline-v1']);
    expect([...worker.store.get('blanmont-offline-v1')!.keys()]).toEqual(['/offline.html']);
    for (const [request] of worker.fetch.mock.calls) expect((request as Request).cache).toBe('reload');
    expect(worker.self.skipWaiting).toHaveBeenCalledOnce();
  });

  it('does not install when the offline page cannot be fetched', async () => {
    const worker = loadWorker(async () => page('missing', 404));
    await expect(lifecycle(worker.listeners.install)).rejects.toThrow(/offline\.html/);
    expect(worker.self.skipWaiting).not.toHaveBeenCalled();
  });

  it('drops older blanmont caches, keeps any other cache, enables navigation preload', async () => {
    const worker = loadWorker(async () => page('ok'));
    worker.store.set('blanmont-offline-v0', new Map());
    worker.store.set('some-other-cache', new Map());
    await lifecycle(worker.listeners.install);
    await lifecycle(worker.listeners.activate);
    expect([...worker.store.keys()].sort()).toEqual(['blanmont-offline-v1', 'some-other-cache']);
    expect(worker.self.registration.navigationPreload.enable).toHaveBeenCalledOnce();
  });
});

describe('public/sw.js fetch', () => {
  it.each([
    ['a script, image or RSC fetch', `${ORIGIN}/_next/static/chunks/app.js`, { mode: 'no-cors' }],
    ['a Server Action or form post', `${ORIGIN}/profile/pass`, { method: 'POST' }],
    ['a cross-origin navigation', 'https://www.strava.com/oauth/authorize', {}],
  ])('leaves %s to the browser', async (_label, url, options) => {
    const worker = await installedWorker(offlineNetwork);
    const { event, response } = fetchEvent(url, options);
    worker.listeners.fetch(event);
    expect(response()).toBeUndefined();
    expect(worker.fetch).not.toHaveBeenCalled();
  });

  it('returns the network response of a page untouched and caches nothing', async () => {
    const served = page('<h1>Pass</h1>');
    const worker = await installedWorker(async () => served);
    const { event, response } = fetchEvent(`${ORIGIN}/profile/pass`);
    worker.listeners.fetch(event);
    expect(await response()).toBe(served);
    expect(worker.caches.open).toHaveBeenCalledTimes(1); // the install, not this navigation
  });

  it('passes server errors through: the offline page is only for a missing network', async () => {
    const worker = await installedWorker(async () => page('Erreur', 500));
    const { event, response } = fetchEvent(`${ORIGIN}/calendrier`);
    worker.listeners.fetch(event);
    expect((await response())!.status).toBe(500);
  });

  it('uses the navigation preload response and never sends the request twice', async () => {
    const preloaded = page('<h1>Accueil</h1>');
    const worker = await installedWorker(offlineNetwork);
    const { event, response } = fetchEvent(`${ORIGIN}/api/auth/strava/callback?code=abc`, {
      preloadResponse: Promise.resolve(preloaded),
    });
    worker.listeners.fetch(event);
    expect(await response()).toBe(preloaded);
    expect(worker.fetch).not.toHaveBeenCalled();
  });

  it('shows the stored offline page when a page cannot be reached', async () => {
    const worker = await installedWorker(offlineNetwork);
    const { event, response } = fetchEvent(`${ORIGIN}/profile/pass`, { preloadResponse: Promise.reject(new TypeError('offline')) });
    worker.listeners.fetch(event);
    expect(await (await response())!.text()).toContain('/offline.html');
  });

  it('lets an API or Next internal URL opened as a page fail the browser way', async () => {
    const worker = await installedWorker(offlineNetwork);
    for (const url of [`${ORIGIN}/api/calendar/ics`, `${ORIGIN}/_next/static/x.txt`, `${ORIGIN}/_vercel/insights`]) {
      const { event, response } = fetchEvent(url);
      worker.listeners.fetch(event);
      expect((await response())!.type).toBe('error');
    }
  });

  it('answers a network error when the offline page is not stored', async () => {
    const worker = loadWorker(offlineNetwork);
    const { event, response } = fetchEvent(`${ORIGIN}/`);
    worker.listeners.fetch(event);
    expect((await response())!.type).toBe('error');
  });
});
