/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLUB_CHANGED, isBackOffice, missesPractice, practiceRun, PRACTICE_ON_COOKIE } from '@/app/lib/practice-club/tab';
import { PRACTICE_TAB_HEADER } from '@/app/lib/practice-club/token';

/** The tab of a practice: every request it sends names the invented club, or it could reach the real one. */

const sent = vi.fn(async (..._: Parameters<typeof fetch>) => new Response('{}'));
const headerOf = (i: number): string | null => new Headers(sent.mock.calls[i][1]?.headers).get(PRACTICE_TAB_HEADER);
const load = (path: string, run?: string): void => {
  delete (window as { __ccbPractice?: unknown }).__ccbPractice;
  window.history.replaceState(null, '', path);
  document.cookie = `${PRACTICE_ON_COOKIE}=${run ?? ''}; path=/; ${run ? '' : 'Max-Age=0'}`;
};
const real = { fetch: window.fetch, push: window.history.pushState, replace: window.history.replaceState, open: XMLHttpRequest.prototype.open };

beforeEach(() => {
  sent.mockClear();
  window.fetch = sent as typeof fetch;
});
afterEach(() => {
  window.fetch = real.fetch;
  window.history.pushState = real.push;
  window.history.replaceState = real.replace;
  XMLHttpRequest.prototype.open = real.open;
  load('/');
});

describe('a tab', () => {
  it('shows the invented club when it was loaded in the back office while the pass is there', () => {
    load('/admin/members', 'run-1');
    expect(practiceRun()).toBe('run-1');
  });

  it('is an ordinary one anywhere else, and says so when it wanders into the back office', () => {
    load('/calendrier', 'run-1');
    expect(practiceRun()).toBeNull();
    expect(window.fetch).toBe(sent);
    expect(missesPractice()).toBe(true);
    load('/admin/brevet/banque', 'run-1');
    expect(practiceRun()).toBeNull();
    load('/admin/members');
    expect(practiceRun()).toBeNull();
    expect(missesPractice()).toBe(false);
  });

  it('knows the back office from the course about it', () => {
    expect(['/admin', '/admin/commandes/banque'].every(isBackOffice)).toBe(true);
    expect(['/', '/administration', '/admin/brevet', '/admin/brevet/libre', '/profile'].some(isBackOffice)).toBe(false);
  });
});

describe('the requests of a practice tab', () => {
  beforeEach(() => {
    load('/admin/members', 'run-1');
    practiceRun();
  });

  it('name the club, whatever the way they are written', async () => {
    await fetch('/api/admin/members', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
    await fetch(new URL('/admin/members', window.location.href));
    await fetch(new Request(new URL('/api/admin/events', window.location.href), { headers: { 'x-a': '1' } }));
    expect([0, 1, 2].map(headerOf)).toEqual(['run-1', 'run-1', 'run-1']);
    expect(new Headers(sent.mock.calls[0][1]?.headers).get('content-type')).toBe('application/json');
    expect(new Headers(sent.mock.calls[2][1]?.headers).get('x-a')).toBe('1');
  });

  it('do not name it to other sites, nor to the course itself', async () => {
    await fetch('https://meteo.example/x');
    await fetch('/api/brevet/progress', { method: 'PUT' });
    expect([0, 1].map(headerOf)).toEqual([null, null]);
  });

  it('do not fetch ahead the public pages, which know nothing of the invented club', async () => {
    const answer = await fetch('/blog/commande-de-saison?_rsc=1', { headers: { rsc: '1', 'next-router-prefetch': '1' } });
    expect(answer.ok).toBe(false);
    expect(sent).not.toHaveBeenCalled();
    await fetch('/admin/blog?_rsc=1', { headers: { rsc: '1', 'next-router-prefetch': '1' } });
    expect(headerOf(0)).toBe('run-1');
  });

  it('tell the coach when something may have changed', async () => {
    const changed = vi.fn();
    window.addEventListener(CLUB_CHANGED, changed);
    await fetch('/api/admin/members');
    await Promise.resolve();
    expect(changed).not.toHaveBeenCalled();
    await fetch('/admin/members', { method: 'POST' });
    await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    window.removeEventListener(CLUB_CHANGED, changed);
  });

  it('stay in the back office when the site moves inside it', () => {
    window.history.pushState(null, '', '/admin/blog');
    expect(window.location.pathname).toBe('/admin/blog');
  });
});
