import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { getMembers } = vi.hoisted(() => ({ getMembers: vi.fn() }));
vi.mock('@/app/lib/firebase/members', () => ({ getMembers }));
vi.mock('@/app/lib/poll-attendance-loader', () => ({ pollRespondentsForRide: vi.fn() }));
vi.mock('@/app/lib/logging/activityLogger', () => ({ recordActivity: vi.fn().mockResolvedValue(undefined) }));

import { POST } from '@/app/api/admin/attendance/route';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as adminModule from '@/app/lib/firebase/admin';

type Tree = Record<string, any>;

/** In-memory RTDB: the calls a tick or an untick makes. */
function fakeDb(tree: Tree) {
  const read = (path: string): any => path.split('/').reduce((node: any, key) => node?.[key], tree) ?? null;
  const write = (path: string, value: unknown): void => {
    const keys = path.split('/');
    const last = keys.pop() as string;
    let node = tree;
    for (const key of keys) node = node[key] ??= {};
    if (value === null) delete node[last];
    else node[last] = value;
  };
  return {
    ref: (path: string) => ({
      once: async () => ({ exists: () => read(path) !== null, val: () => read(path) }),
      set: async (value: unknown) => write(path, value),
      remove: async () => write(path, null),
      update: async (fields: Tree) => Object.entries(fields).forEach(([k, v]) => write(`${path}/${k}`, v)),
    }),
  };
}

const post = (body: Tree) =>
  POST(new NextRequest('http://localhost:3000/api/admin/attendance', { method: 'POST', body: JSON.stringify(body) }));

describe('a tick made on the website reaches the Carré Vert', () => {
  let tree: Tree;

  beforeEach(() => {
    vi.restoreAllMocks();
    getMembers.mockResolvedValue([
      { id: 'member_ana', name: 'Ana Vélo' },
      { id: 'member_new', name: 'Nouveau Membre' },
    ]);
    tree = {
      attendance: {},
      leaderboard: { entry_ana: { name: 'Ana Velo', group: 'A', rides: 1, dates: ['03/01/2027'] } },
    };
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue(fakeDb(tree) as any);
    vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
      authorized: true,
      user: { id: 'adm', name: 'Admin', isAdmin: true },
    } as any);
  });

  const express = { eventId: 'ev-1', isoDate: '2027-01-09', memberId: 'member_ana', name: 'Ana Vélo', group: 'A' };

  it('adds the day to the leaderboard entry of a member ticked in Pointage Express', async () => {
    expect((await post({ ...express, action: 'add' })).status).toBe(200);
    expect(tree.attendance['ev-1'].members.member_ana).toMatchObject({ name: 'Ana Vélo' });
    expect(tree.leaderboard.entry_ana).toMatchObject({ dates: ['03/01/2027', '09/01/2027'], rides: 2 });
  });

  it('does not add the same day twice', async () => {
    await post({ ...express, action: 'add' });
    await post({ ...express, action: 'add' });
    expect(tree.leaderboard.entry_ana.dates).toEqual(['03/01/2027', '09/01/2027']);
  });

  it('unticking in Pointage Express takes off the tick made on the Carré Vert page, and the day', async () => {
    tree.attendance['ev-1'] = { isoDate: '2027-01-09', members: { entry_ana: { memberId: 'entry_ana', name: 'Ana Velo' } } };
    tree.leaderboard.entry_ana.dates.push('09/01/2027');
    expect((await post({ ...express, action: 'remove' })).status).toBe(200);
    expect(tree.attendance['ev-1'].members).toEqual({});
    expect(tree.leaderboard.entry_ana).toMatchObject({ dates: ['03/01/2027'], rides: 1 });
  });

  it('saves the tick of a member without a leaderboard entry, and creates none', async () => {
    expect((await post({ ...express, memberId: 'member_new', name: 'Nouveau Membre', action: 'add' })).status).toBe(200);
    expect(tree.attendance['ev-1'].members.member_new).toBeDefined();
    expect(Object.keys(tree.leaderboard)).toEqual(['entry_ana']);
  });
});
