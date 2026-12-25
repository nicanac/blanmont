import { describe, expect, it } from 'vitest';
import { defaultAffiliationConfig } from '@/app/lib/affiliation/config';
import { createMemoryRtdb } from '@/app/lib/firebase/memory-rtdb';
import { buildClub, CAMPAIGN, ogm, ogmText, publicTree, type Tree } from '@/app/lib/practice-club/club';
import { closeClub, clubOf, openClub } from '@/app/lib/practice-club/store';
import { PRACTICE_MAX_AGE_SECONDS } from '@/app/lib/practice-club/token';
import { LEARNER } from './fixtures';

/** The invented club has to hold together on any day of the year: the missions count on what it contains. */

type Rows = Record<string, Record<string, unknown>>;
const DAY = 86_400_000;
const node = (club: Tree, name: string): Rows => (club[name] ?? {}) as Rows;
/** Every tenth day of two seasons, at both ends of the day, and the days around New Year. */
const DAYS = [
  ...Array.from({ length: 73 }, (_, i) => new Date(Date.UTC(2027, 0, 1, i % 2 ? 23 : 1) + i * 10 * DAY)),
  new Date('2026-12-31T22:30:00Z'),
  new Date('2026-12-31T23:30:00Z'),
  new Date('2028-02-29T12:00:00Z'),
];

describe('the invented club, all year long', () => {
  const clubs = DAYS.map((now) => ({ now, club: buildClub({ now, learner: LEARNER }) }));

  it('always has a ride to come, rides already ridden and an open poll', () => {
    for (const { now, club } of clubs) {
      const days = Object.values(node(club, 'calendar-events')).map((e) => String(e.isoDate));
      const today = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' });
      expect(days.some((d) => d >= today), today).toBe(true);
      expect(days.filter((d) => d < today).length, today).toBeGreaterThan(3);
      expect(Object.keys(node(club, 'attendance')).length, today).toBeGreaterThan(3);
      expect(Object.values(node(club, 'weekend-polls')).filter((p) => p.status === 'active'), today).toHaveLength(1);
    }
  });

  it('always has something on every desk of the committee', () => {
    for (const { now, club } of clubs) {
      const of = (name: string, test: (r: Record<string, unknown>) => boolean): number => Object.values(node(club, name)).filter(test).length;
      const when = now.toISOString();
      expect(of('contact-requests', (r) => r.status === 'new'), when).toBe(1);
      expect(of('trial-requests', (r) => r.status === 'pending'), when).toBe(1);
      expect(of('affiliation-requests', (r) => r.status === 'new'), when).toBe(2);
      expect(of('bank-transactions', (r) => r.status === 'unmatched'), when).toBe(2);
      expect(of('blog', (r) => r.isPublished === false), when).toBe(1);
      expect(node(club, 'equipment-campaigns')[CAMPAIGN].status, when).toBe('open');
      expect(Object.keys(club['activity-logs'] as Tree), when).toEqual([when.slice(0, 7)]);
    }
  });

  it('counts every presence once: the ranking is the sum of the rides', () => {
    for (const { now, club } of clubs) {
      const year = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' }).slice(0, 4);
      const attendance = node(club, 'attendance');
      for (const line of Object.values(node(club, 'leaderboard'))) {
        const rides = Object.values(attendance).filter((a) => String(a.isoDate).startsWith(year) && line.id as string in (a.members as Tree));
        expect(line.rides, `${line.name} ${now.toISOString()}`).toBe(rides.length);
      }
    }
  });
});

describe('the people and the money of the club', () => {
  const club = buildClub({ now: new Date('2027-01-05T10:00:00Z'), learner: LEARNER });
  // Without the drawings of the routes, whose letters can look like anything.
  const text = JSON.stringify(publicTree(createMemoryRtdb(club)));

  it('are invented: every address is @exemple.be, and the bank account is not the one of the club', () => {
    const mails = [...text.matchAll(/[\w.+-]+@([\w.-]+)/g)].map((m) => m[1]);
    expect(mails.length).toBeGreaterThan(20);
    expect([...new Set(mails)]).toEqual(['exemple.be']);
    const real = defaultAffiliationConfig().payment.iban;
    expect(real).toMatch(/^BE\d{14}$/);
    expect(text.replace(/\s/g, '')).not.toContain(real);
  });

  it('keep the officer who practises, with their own roles', () => {
    expect(node(club, 'members')[LEARNER.id]).toMatchObject({ name: 'Julie Martin', role: ['Secrétaire'] });
    expect(text).not.toContain('"moi"');
  });

  it('are as many as the sandbox says (Departure.tsx)', () => {
    expect(Object.keys(node(club, 'members'))).toHaveLength(19);
  });

  it('use valid structured communications', () => {
    expect(ogmText(ogm(909337554))).toBe('+++090/9337/55493+++');
    // The remainder is never 0: 97 stands for it.
    expect(ogm(97)).toBe('000000009797');
    for (const order of Object.values(node(club, 'equipment-orders'))) {
      const ref = String(order.paymentReference);
      expect(ref, String(order.id)).toMatch(/^\d{12}$/);
      expect((Number(ref.slice(0, 10)) % 97 || 97) === Number(ref.slice(10)), String(order.id)).toBe(true);
    }
  });

  it('give the coach neither the devices, nor the accounts, nor the drawings of the routes', () => {
    const database = createMemoryRtdb({ ...club, 'practice-accounts': { a: { uid: 'a' } } });
    const seen = publicTree(database);
    expect(seen).not.toHaveProperty('push-subscriptions');
    expect(seen).not.toHaveProperty('practice-accounts');
    expect(JSON.stringify(seen.traces)).not.toContain('polyline');
    expect(Object.keys(seen.traces as Tree)).toEqual(Object.keys(node(club, 'traces')));
    // Only the copy is lighter.
    expect(JSON.stringify(database.read('traces'))).toContain('polyline');
  });
});

describe('the open clubs', () => {
  it('are one per officer: a new practice closes the one before', async () => {
    const first = openClub('run-a', 'officer-1', { blog: { a: { title: 'A' } } });
    openClub('run-b', 'officer-2', {});
    openClub('run-c', 'officer-1', {});
    expect(clubOf('run-a')).toBeNull();
    expect(clubOf('run-b')).not.toBeNull();
    // Whatever still writes to the closed club changes nothing in the new one.
    await first.ref('blog/a').remove();
    expect(clubOf('run-c')?.read('blog')).toBeUndefined();
    expect(closeClub('run-b')).toBe(true);
    expect(closeClub('run-b')).toBe(false);
    closeClub('run-c');
  });

  it('never fill the memory: the oldest goes first, and none outlives its pass', () => {
    const start = Date.now();
    for (let i = 0; i < 40; i += 1) openClub(`many-${i}`, `officer-${i}`, {}, start + i);
    const open = Array.from({ length: 40 }, (_, i) => clubOf(`many-${i}`) !== null);
    expect(open.filter(Boolean)).toHaveLength(30);
    expect(open.slice(0, 10)).toEqual(Array(10).fill(false));
    openClub('later', 'officer-later', {}, start + PRACTICE_MAX_AGE_SECONDS * 1000 + 1000);
    expect(clubOf('many-39')).toBeNull();
    closeClub('later');
  });
});
