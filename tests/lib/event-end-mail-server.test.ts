import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Database } from 'firebase-admin/database';

const { getMembers, pollRespondentsForRide, sendMail, mailConfigured } = vi.hoisted(() => ({
  getMembers: vi.fn(),
  pollRespondentsForRide: vi.fn(),
  sendMail: vi.fn(),
  mailConfigured: vi.fn(),
}));
vi.mock('@/app/lib/firebase/members', () => ({ getMembers }));
vi.mock('@/app/lib/poll-attendance-loader', () => ({ pollRespondentsForRide }));
vi.mock('@/app/lib/mail/send', () => ({ sendMail, mailConfigured }));

import { sendEventEndMail } from '@/app/lib/event-end-mail-server';

type Tree = Record<string, any>;

/** In-memory RTDB: the calls the module makes (once, set, child, transaction). */
function fakeDb(initial: Tree) {
  const tree: Tree = structuredClone(initial);
  const read = (path: string): any => path.split('/').reduce((node: any, key) => node?.[key], tree) ?? null;
  const write = (path: string, value: unknown): void => {
    const keys = path.split('/');
    const last = keys.pop() as string;
    let node = tree;
    for (const key of keys) node = node[key] ??= {};
    if (value === null) delete node[last];
    else node[last] = structuredClone(value);
  };
  const ref = (path: string): any => ({
    once: async () => {
      const value = read(path);
      return { exists: () => value !== null, val: () => structuredClone(value) };
    },
    set: async (value: unknown) => write(path, value),
    child: (key: string) => ref(`${path}/${key}`),
    transaction: async (update: (current: unknown) => unknown) => {
      const current = read(path);
      const next = update(current === null ? null : structuredClone(current));
      if (next === undefined) return { committed: false, snapshot: { val: () => current } };
      write(path, next);
      return { committed: true, snapshot: { val: () => next } };
    },
  });
  return { db: { ref } as unknown as Database, tree };
}

const MEMBERS = [
  { id: 'ana', name: 'Ana Velo', role: ['Member'], email: 'ana@club.be' },
  { id: 'bob', name: 'Bob Sprint', role: ['Member'], email: 'bob@club.be' },
  { id: 'cid', name: 'Cid Côte', role: ['Member'], email: 'cid@club.be' },
  { id: 'cap', name: 'Cap Route', role: ['Capitaine de Route'], email: 'cap@club.be' },
  { id: 'adm', name: 'Ad Min', role: ['Admin'], email: 'admin@club.be' },
];

const baseTree = (): Tree => ({
  'calendar-events': { evt: { isoDate: '2026-12-05', location: 'Blanmont', departure: '9h00' } },
  attendance: {
    evt: {
      isoDate: '2026-12-05',
      members: {
        ana: { memberId: 'ana', name: 'Ana Velo', group: 'A', markedAt: '2026-12-05T08:00:00Z' },
        bob: { memberId: 'bob', name: 'Bob Sprint', group: 'B', markedAt: '2026-12-05T08:05:00Z' },
      },
      pollPrefill: { at: '2026-12-05T07:00:00Z', memberIds: { ana: true } },
    },
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('ADMIN_EMAILS', '');
  getMembers.mockResolvedValue(MEMBERS);
  pollRespondentsForRide.mockResolvedValue([
    { memberId: 'ana', name: 'Ana Velo', group: 'A', slotsLabel: 'Samedi matin' },
    { memberId: 'cid', name: 'Cid Côte', group: 'C', slotsLabel: 'Samedi matin' },
    { memberId: 'gone', name: 'Ancien membre', group: null, slotsLabel: 'Samedi matin' },
  ]);
  mailConfigured.mockReturnValue(true);
  sendMail.mockImplementation(async ({ to }: { to: string[] }) => ({ sent: true, recipients: to.length }));
});

describe('sendEventEndMail', () => {
  it('mails the admins and captains the ticked riders and the poll respondents still to tick, then records it', async () => {
    const { db, tree } = fakeDb(baseTree());
    const outcome = await sendEventEndMail(db, 'evt', { by: 'cron' });

    expect(outcome).toEqual({ status: 'sent', recipients: 2, riders: 2, missing: 1 });
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toEqual(['admin@club.be', 'cap@club.be']);
    expect(mail.text).toContain('Ana Velo (groupe A) · pré-coché depuis le sondage');
    expect(mail.text).toContain('- Bob Sprint (groupe B)\n');
    // Cid answered the poll and is not ticked; a respondent who left the roster is not listed.
    expect(mail.text).toContain('- Cid Côte (groupe C)');
    expect(mail.text).not.toContain('Ancien membre');
    expect(tree.attendance.evt.endMail).toMatchObject({ by: 'cron', recipients: 2 });
    expect(typeof tree.attendance.evt.endMail.at).toBe('string');
  });

  it('sends once: a second trigger finds the marker', async () => {
    const { db } = fakeDb(baseTree());
    await sendEventEndMail(db, 'evt', { by: 'cron' });
    const again = await sendEventEndMail(db, 'evt', { by: 'Capitaine' });

    expect(again).toMatchObject({ status: 'already-sent' });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('resends on demand and takes the marker over', async () => {
    const { db, tree } = fakeDb(baseTree());
    await sendEventEndMail(db, 'evt', { by: 'cron' });
    const again = await sendEventEndMail(db, 'evt', { by: 'Capitaine', force: true });

    expect(again.status).toBe('sent');
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(tree.attendance.evt.endMail.by).toBe('Capitaine');
  });

  it('two triggers at the same moment send one email', async () => {
    const { db } = fakeDb(baseTree());
    const outcomes = await Promise.all([
      sendEventEndMail(db, 'evt', { by: 'cron' }),
      sendEventEndMail(db, 'evt', { by: 'Capitaine' }),
    ]);

    expect(outcomes.map((o) => o.status).sort()).toEqual(['already-sent', 'sent']);
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('releases the marker when the send fails, so the next trigger tries again', async () => {
    const { db, tree } = fakeDb(baseTree());
    sendMail.mockResolvedValueOnce({ sent: false, reason: 'failed', error: 'connect ECONNREFUSED' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await sendEventEndMail(db, 'evt', { by: 'cron' })).toEqual({ status: 'failed', error: 'connect ECONNREFUSED' });
    expect(tree.attendance.evt.endMail).toBeUndefined();
    expect((await sendEventEndMail(db, 'evt', { by: 'cron' })).status).toBe('sent');
  });

  it('a failed resend keeps the record of the earlier send', async () => {
    const { db, tree } = fakeDb(baseTree());
    await sendEventEndMail(db, 'evt', { by: 'cron' });
    const earlier = structuredClone(tree.attendance.evt.endMail);
    sendMail.mockResolvedValueOnce({ sent: false, reason: 'failed', error: 'down' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await sendEventEndMail(db, 'evt', { by: 'Capitaine', force: true })).status).toBe('failed');
    expect(tree.attendance.evt.endMail).toEqual(earlier);
  });

  it('is not-found for an unknown ride', async () => {
    const { db } = fakeDb(baseTree());
    expect(await sendEventEndMail(db, 'nope', { by: 'cron' })).toEqual({ status: 'not-found' });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('has nothing to check when nobody is ticked and nobody answered the poll', async () => {
    const tree = baseTree();
    delete tree.attendance.evt.members;
    pollRespondentsForRide.mockResolvedValue([]);
    const { db } = fakeDb(tree);

    expect(await sendEventEndMail(db, 'evt', { by: 'cron' })).toEqual({ status: 'nothing-to-check' });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('still mails a ride nobody ticked when the poll had answers', async () => {
    const tree = baseTree();
    delete tree.attendance.evt.members;
    const { db } = fakeDb(tree);

    expect(await sendEventEndMail(db, 'evt', { by: 'cron' })).toMatchObject({ status: 'sent', riders: 0, missing: 2 });
  });

  it('reports a mail setup that is missing, without claiming the ride', async () => {
    mailConfigured.mockReturnValue(false);
    const { db, tree } = fakeDb(baseTree());

    expect(await sendEventEndMail(db, 'evt', { by: 'cron' })).toEqual({ status: 'not-configured' });
    expect(tree.attendance.evt.endMail).toBeUndefined();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('reports when no admin or captain has an address', async () => {
    getMembers.mockResolvedValue(MEMBERS.filter((m) => m.role[0] === 'Member'));
    const { db, tree } = fakeDb(baseTree());

    expect(await sendEventEndMail(db, 'evt', { by: 'cron' })).toEqual({ status: 'no-recipient' });
    expect(tree.attendance.evt.endMail).toBeUndefined();
  });
});
