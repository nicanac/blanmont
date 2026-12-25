import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const getSessionUserFromRequest = vi.fn();
const store = { get: vi.fn(), save: vi.fn(), clear: vi.fn() };

vi.mock('@/app/lib/auth/session', () => ({
  getSessionUserFromRequest: (...args: unknown[]) => getSessionUserFromRequest(...args),
}));
vi.mock('@/app/lib/firebase/brevet', () => ({
  getBrevetProgress: (...args: unknown[]) => store.get(...args),
  saveBrevetProgress: (...args: unknown[]) => store.save(...args),
  deleteBrevetProgress: (...args: unknown[]) => store.clear(...args),
}));

import { SimulationDryRunError } from '@/app/lib/auth/simulation-guard';
import { DELETE, GET, PUT } from '@/app/api/brevet/progress/route';

const API = 'http://localhost:3000/api/brevet/progress';
const put = (body: unknown): Promise<Response> =>
  PUT(new NextRequest(API, { method: 'PUT', body: typeof body === 'string' ? body : JSON.stringify(body) }));
const mine = { stamps: { pass: { doneAt: '2027-01-02T09:00:00.000Z', level: 3 } }, cards: {} };

beforeEach(() => {
  vi.clearAllMocks();
  getSessionUserFromRequest.mockResolvedValue({ id: 'm1', name: 'Julie', role: ['Membre'] });
  store.get.mockResolvedValue({ stamps: {}, cards: {} });
  store.save.mockImplementation(async (_: string, p: unknown) => p);
});

describe('/api/brevet/progress', () => {
  it('needs a session for everything', async () => {
    getSessionUserFromRequest.mockResolvedValue(null);
    const answers = [await GET(new NextRequest(API)), await put({ progress: mine }), await DELETE(new NextRequest(API, { method: 'DELETE' }))];
    expect(answers.map((r) => r.status)).toEqual([401, 401, 401]);
    expect(store.save).not.toHaveBeenCalled();
    expect(store.clear).not.toHaveBeenCalled();
  });

  it('reads and writes only the record of the session', async () => {
    const res = await put({ progress: { ...mine, memberId: 'someone-else' } });
    expect(res.status).toBe(200);
    expect(store.save).toHaveBeenCalledWith('m1', mine);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    await GET(new NextRequest(`${API}?memberId=someone-else`));
    expect(store.get).toHaveBeenCalledWith('m1');
  });

  it('creates no record for a member who only looked', async () => {
    expect((await put({ progress: { stamps: {}, cards: {} } })).status).toBe(200);
    expect(store.save).not.toHaveBeenCalled();
  });

  it('refuses what is not a progress', async () => {
    expect((await put('{')).status).toBe(400);
    expect((await put({ progress: 'x' })).status).toBe(400);
    expect((await put({ progress: { x: 'y'.repeat(70_000) } })).status).toBe(413);
    expect(store.save).not.toHaveBeenCalled();
  });

  it('says so when an administrator is looking as a member', async () => {
    store.save.mockRejectedValue(new SimulationDryRunError());
    expect((await put({ progress: mine })).status).toBe(409);
  });

  it('hides the detail of a failure', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    store.get.mockRejectedValue(new Error('secret detail'));
    const res = await GET(new NextRequest(API));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
    quiet.mockRestore();
  });

  it('forgets everything on demand', async () => {
    expect((await DELETE(new NextRequest(API, { method: 'DELETE' }))).status).toBe(200);
    expect(store.clear).toHaveBeenCalledWith('m1');
  });
});
