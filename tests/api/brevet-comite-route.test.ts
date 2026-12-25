import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const identity = vi.fn();
vi.mock('@/app/lib/auth/session', async (original) => ({ ...(await original<object>()), getEffectiveIdentity: () => identity() }));

import { DELETE, GET, PATCH, POST } from '@/app/api/brevet/comite/route';
import { clearAdminAccessCache } from '@/app/lib/auth/admin-access';
import { COMMITTEE_MISSIONS } from '@/app/lib/comite/missions';
import { clubOf } from '@/app/lib/practice-club/store';
import { readPass } from '@/app/lib/practice-club/token';
import { asSession, fakeDb, USERS, type TestUser } from '../lib/rbac-fixtures';

/** Opens, shows, plays and closes the invented club of an officer (docs/brevet.md). */

const API = 'http://localhost:3000/api/brevet/comite';
const as = (u: TestUser | null, simulation: unknown = null): void => void identity.mockResolvedValue({ effective: u && asSession(u), simulation });
const start = (course: unknown): Promise<Response> => POST(new NextRequest(API, { method: 'POST', body: JSON.stringify({ course }) }));
const cookiesOf = (res: Response): Record<string, string> => Object.fromEntries(res.headers.getSetCookie().map((c) => c.split(';')[0].split('=') as [string, string]));
const ask = (url: string, pass: string, init: { method?: string; body?: unknown } = {}): NextRequest =>
  new NextRequest(`${API}${url}`, { method: init.method ?? 'GET', headers: { cookie: `ccb_practice=${pass}` }, ...(init.body !== undefined && { body: JSON.stringify(init.body) }) });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  clearAdminAccessCache();
  fakeDb({}); // suggested rights, default group names
});
afterEach(() => vi.restoreAllMocks());

describe('/api/brevet/comite', () => {
  it('opens a club only for an officer, and only on their own pages', async () => {
    as(null);
    expect((await start('banque')).status).toBe(401);
    as(USERS.member);
    expect((await start('libre')).status).toBe(403);
    as(USERS.tresorier);
    expect((await start('acces')).status).toBe(403);
    expect((await start('banque')).status).toBe(200);
    expect((await start('epreuve')).status).toBe(200);
    expect((await start('inconnu')).status).toBe(404);
    expect((await start('../x')).status).toBe(404);
  });

  it('refuses to start from « Voir en tant que… »', async () => {
    as(USERS.tresorier, { kind: 'member' });
    const res = await start('banque');
    expect(res.status).toBe(409);
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it('gives a signed pass that the page cannot read, and its readable twin', async () => {
    as(USERS.tresorier);
    const res = await start('banque');
    const { run, start: path } = (await res.json()) as { run: string; start: string };
    expect(path).toMatch(/^\/admin\/commandes/);
    const [pass, twin] = ['ccb_practice', 'ccb_practice_on'].map((n) => res.headers.getSetCookie().find((c) => c.startsWith(`${n}=`)) ?? '');
    expect(pass).toMatch(/HttpOnly/i);
    expect(pass).toMatch(/SameSite=lax/i);
    expect(twin).not.toMatch(/HttpOnly/i);
    expect(readPass(cookiesOf(res).ccb_practice)).toMatchObject({ run, memberId: 'tres-1', course: 'banque' });
    expect(cookiesOf(res).ccb_practice_on).toBe(run);
  });

  it('shows the club to its own pass, and only what changed', async () => {
    as(USERS.tresorier);
    const res = await start('banque');
    const { run } = (await res.json()) as { run: string };
    const pass = cookiesOf(res).ccb_practice;
    const seen = await GET(ask(`?run=${run}&since=0`, pass));
    const { version, course, tree } = (await seen.json()) as { version: number; course: string; tree: Record<string, Record<string, unknown>> };
    expect(course).toBe('banque');
    expect(tree.members['tres-1']).toMatchObject({ name: 'tres-1' });
    expect(tree).not.toHaveProperty('push-subscriptions');
    expect((await GET(ask(`?run=${run}&since=${version}`, pass))).status).toBe(204);
    expect((await GET(ask('?run=another&since=0', pass))).status).toBe(410);
    expect((await GET(ask(`?run=${run}&since=0`, 'forged.pass'))).status).toBe(410);
    // A new practice of the same officer closes this one.
    await start('commandes');
    expect((await GET(ask(`?run=${run}&since=0`, pass))).status).toBe(410);
  });

  it('plays the scene of a step on the invented club', async () => {
    const mission = COMMITTEE_MISSIONS.find((m) => m.steps.some((s) => s.scene))!;
    const step = mission.steps.find((s) => s.scene)!;
    as(USERS.admin);
    const res = await start(mission.id);
    const { run } = (await res.json()) as { run: string };
    const pass = cookiesOf(res).ccb_practice;
    // As if the officer had just opened the poll: the peloton answers it.
    await clubOf(run)!.ref('weekend-polls/poll-1').set({ id: 'poll-1', status: 'active' });
    const before = JSON.stringify(clubOf(run)!.read(''));
    expect((await PATCH(ask('', pass, { method: 'PATCH', body: { step: 'inconnu' } }))).status).toBe(404);
    expect(JSON.stringify(clubOf(run)!.read(''))).toBe(before);
    expect((await PATCH(ask('', pass, { method: 'PATCH', body: { step: step.id } }))).status).toBe(204);
    expect(JSON.stringify(clubOf(run)!.read(''))).not.toBe(before);
  });

  it('closes the club and takes the pass back', async () => {
    as(USERS.tresorier);
    const res = await start('banque');
    const { run } = (await res.json()) as { run: string };
    const gone = await DELETE(ask('', cookiesOf(res).ccb_practice, { method: 'DELETE' }));
    expect(gone.status).toBe(204);
    expect(clubOf(run)).toBeNull();
    expect(gone.headers.getSetCookie().every((c) => /Max-Age=0/i.test(c))).toBe(true);
    expect((await DELETE(new NextRequest(API, { method: 'DELETE' }))).status).toBe(204);
  });
});
