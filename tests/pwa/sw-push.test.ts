import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/** The push and notificationclick handlers of public/sw.js (docs/pwa.md « Notifications »). */
const ORIGIN = 'https://cc-blanmont.be';
const SOURCE = fs.readFileSync(path.resolve(__dirname, '../../public/sw.js'), 'utf8');

type Listener = (event: unknown) => void;

function loadWorker(windows: Array<{ url: string; focus: () => Promise<void>; navigate?: (url: string) => Promise<void> }> = []) {
  const listeners: Record<string, Listener> = {};
  const showNotification = vi.fn(async () => {});
  const openWindow = vi.fn(async () => {});
  const self = {
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    location: new URL(`${ORIGIN}/sw.js`),
    registration: { showNotification },
    clients: { matchAll: vi.fn(async () => windows), openWindow },
  };
  vm.runInNewContext(SOURCE, { self, URL, caches: {}, fetch: vi.fn(), Request, Response });
  return { listeners, showNotification, openWindow };
}

/** Fires an event and waits for what it handed to waitUntil(). */
async function fire(listener: Listener, event: Record<string, unknown>): Promise<void> {
  let pending: Promise<unknown> = Promise.resolve();
  listener({ ...event, waitUntil: (p: Promise<unknown>) => (pending = p) });
  await pending;
}

const pushEvent = (payload: unknown) => ({ data: { json: () => payload } });

describe('push handler', () => {
  it('shows the notification the server sent, with its tag and link', async () => {
    const worker = loadWorker();
    await fire(worker.listeners.push, pushEvent({ title: 'Nouvelle trace', body: 'Boucle Sud · 92 km', url: '/traces/t1', tag: 'trace' }));
    expect(worker.showNotification).toHaveBeenCalledWith('Nouvelle trace', {
      body: 'Boucle Sud · 92 km',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'trace',
      data: { url: '/traces/t1' },
    });
  });

  it('never links outside the site', async () => {
    const worker = loadWorker();
    for (const url of ['https://evil.example', '//evil.example', 42, undefined]) {
      worker.showNotification.mockClear();
      await fire(worker.listeners.push, pushEvent({ title: 'T', url }));
      expect((worker.showNotification.mock.calls[0] as unknown[])[1]).toMatchObject({ data: { url: '/' } });
    }
  });

  it('still shows something for an empty or unreadable payload (the browser requires it)', async () => {
    const worker = loadWorker();
    await fire(worker.listeners.push, { data: null });
    expect(worker.showNotification).toHaveBeenLastCalledWith('CC Saint-Martin Blanmont', expect.objectContaining({ body: '', data: { url: '/' } }));
    await fire(worker.listeners.push, { data: { json: () => { throw new SyntaxError('not json'); } } });
    expect(worker.showNotification).toHaveBeenCalledTimes(2);
  });
});

describe('notificationclick handler', () => {
  const click = (url?: string) => ({ notification: { close: vi.fn(), data: url ? { url } : undefined } });

  it('closes the notification and opens the page when the site is not open', async () => {
    const worker = loadWorker([]);
    const event = click('/sondage');
    await fire(worker.listeners.notificationclick, event);
    expect(event.notification.close).toHaveBeenCalled();
    expect(worker.openWindow).toHaveBeenCalledWith(`${ORIGIN}/sondage`);
  });

  it('focuses and navigates a window of the site that is already open', async () => {
    const focus = vi.fn(async () => {});
    const navigate = vi.fn(async () => {});
    const worker = loadWorker([
      { url: 'https://other.example/', focus: vi.fn(async () => {}) },
      { url: `${ORIGIN}/calendrier`, focus, navigate },
    ]);
    await fire(worker.listeners.notificationclick, click('/traces/t1'));
    expect(focus).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(`${ORIGIN}/traces/t1`);
    expect(worker.openWindow).not.toHaveBeenCalled();
  });

  it('opens the home page when the notification carries no link', async () => {
    const worker = loadWorker([]);
    await fire(worker.listeners.notificationclick, click());
    expect(worker.openWindow).toHaveBeenCalledWith(`${ORIGIN}/`);
  });
});
