import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const asked = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({
  headers: async () => asked.headers,
  cookies: async () => ({ get: () => undefined }),
}));

// First: it prepares the request store of Next.
import { asRequest, passFor, RUN } from './fixtures';
import { assertNotSimulating, SimulationDryRunError } from '@/app/lib/auth/simulation-guard';
import { currentPass, isPractising, passOf, PracticeOverError } from '@/app/lib/practice-club/mode';
import { PRACTICE_COOKIE, PRACTICE_PAGE_HEADER, PRACTICE_TAB_HEADER, readPass } from '@/app/lib/practice-club/token';

/** Who is in the invented club, and who is not: the question the whole practice rests on. */

const reader = (headers: Record<string, string>, cookie?: string) => ({
  header: (name: string) => headers[name],
  cookie: (name: string) => (name === PRACTICE_COOKIE ? cookie : undefined),
});

beforeEach(() => {
  asked.headers = new Headers();
});
afterEach(() => vi.unstubAllEnvs());

describe('the pass', () => {
  it('is read back as it was signed', () => {
    expect(readPass(passFor())).toMatchObject({ run: RUN, memberId: 'sec-1', course: 'membres' });
  });

  it('is refused when it is absent, altered, out of date or signed with another secret', () => {
    const pass = passFor();
    const [payload, signature] = pass.split('.');
    const forged = Buffer.from(JSON.stringify({ run: 'x', memberId: 'admin-1', course: 'x', exp: 4e9 })).toString('base64url');
    for (const wrong of [undefined, null, '', payload, `${forged}.${signature}`, `${payload}.`, `${pass}.x`, `${payload}.${signature.slice(1)}`]) {
      expect(readPass(wrong), String(wrong)).toBeNull();
    }
    expect(readPass(pass, Date.now() + 2 * 3600_000)).toBeNull();
    vi.stubEnv('SESSION_SECRET', 'another-secret-of-at-least-32-characters-long');
    expect(readPass(pass)).toBeNull();
  });
});

describe('a request', () => {
  it('is an ordinary one without the header, even while the browser holds a pass', () => {
    expect(passOf(reader({}, passFor()))).toBeNull();
  });

  it('is of the practice from its tab, or on a page the proxy marked', () => {
    expect(passOf(reader({ [PRACTICE_TAB_HEADER]: RUN }, passFor()))?.run).toBe(RUN);
    expect(passOf(reader({ [PRACTICE_PAGE_HEADER]: '1' }, passFor()))?.run).toBe(RUN);
  });

  it('is refused from a practice tab whose pass is over or belongs to another club', () => {
    expect(() => passOf(reader({ [PRACTICE_TAB_HEADER]: RUN }))).toThrow(PracticeOverError);
    expect(() => passOf(reader({ [PRACTICE_TAB_HEADER]: RUN }, passFor('another-club')))).toThrow(PracticeOverError);
    expect(() => passOf(reader({ [PRACTICE_TAB_HEADER]: RUN }, passFor(RUN, 'sec-1', 'membres', -1)))).toThrow(PracticeOverError);
  });
});

describe('the request store of Next', () => {
  // `currentPass` reads it without `await`: this test breaks the day Next moves it.
  it('gives the pass of the running request, and nothing outside one', async () => {
    expect(currentPass()).toBeNull();
    const headers = { [PRACTICE_TAB_HEADER]: RUN };
    expect(asRequest(headers, { [PRACTICE_COOKIE]: passFor() }, isPractising)).toBe(true);
    expect(asRequest({}, { [PRACTICE_COOKIE]: passFor() }, isPractising)).toBe(false);
    expect(() => asRequest(headers, {}, isPractising)).toThrow(PracticeOverError);
  });
});

describe('the last lock', () => {
  it('refuses a real write asked by a practice, read through the public headers of Next', async () => {
    await expect(assertNotSimulating()).resolves.toBeUndefined();
    asked.headers = new Headers({ [PRACTICE_TAB_HEADER]: RUN });
    await expect(assertNotSimulating()).rejects.toBeInstanceOf(SimulationDryRunError);
    asked.headers = new Headers({ [PRACTICE_PAGE_HEADER]: '1' });
    await expect(assertNotSimulating()).rejects.toBeInstanceOf(SimulationDryRunError);
  });
});
