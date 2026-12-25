import { describe, expect, it } from 'vitest';
import { searchHowTos } from '@/app/lib/brevet/howto-search';
import { waysOf } from '@/app/components/brevet/HubStart';
import { rideOf } from '@/app/components/brevet/Logbook';
import { cameraOn } from '@/app/components/brevet/RideMap';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { ROUTE } from '@/app/lib/brevet/course';
import { HOWTOS } from '@/app/lib/brevet/howto';
import { MISSIONS } from '@/app/lib/brevet/missions';
import { pelotonRows } from '@/app/lib/brevet/peloton';
import { EMPTY_PROGRESS, type BrevetProgress } from '@/app/lib/brevet/progress';
import { realStepsOf, type RealFacts } from '@/app/lib/brevet/real-steps';
import { bankOf, dueQuestions, knownQuestions, SITTING } from '@/app/lib/brevet/review';

const stamp = (level: 1 | 2 | 3 = 3, doneAt = '2027-01-02T09:00:00.000Z') => ({ doneAt, level });
const all: BrevetProgress = { stamps: Object.fromEntries(CATALOGUE.map((m) => [m.id, stamp()])), cards: {} };
const TODAY = '2027-01-10';

const { climbOf, coursePath, legPath, pointOnLeg, profileLine, rideAt } = ROUTE;

describe('what to do next', () => {
  it('follows the person around the course', () => {
    expect(waysOf(EMPTY_PROGRESS, TODAY)).toMatchObject({ main: { href: '/brevet/se-reperer' }, other: { href: '/brevet/epreuve' } });
    expect(waysOf({ ...EMPTY_PROGRESS, stamps: { 'se-reperer': stamp() } }, TODAY).main).toEqual({ href: '/brevet/profil', label: 'Vers Gentinnes' });
    expect(waysOf(all, TODAY).main.href).toBe('/brevet/epreuve');
    expect(waysOf({ ...all, exam: { passedAt: TODAY, score: 90 } }, TODAY).main.href).toBe('/brevet/certificat');
  });

  it('offers the review as soon as a question is due', () => {
    const due: BrevetProgress = { ...all, cards: { x: { box: 0, due: TODAY } } };
    expect(waysOf(due, TODAY).other).toEqual({ href: '/brevet/revision', label: 'Réviser 1 question' });
    expect(waysOf({ ...due, exam: { passedAt: TODAY, score: 90 } }, TODAY).main.href).toBe('/brevet/revision');
  });
});

describe('the rider on the map', () => {
  it('follows the pages, and stops at both ends', () => {
    const marks = [0, 100, 300];
    expect([-50, 0, 50, 100, 200, 300, 900].map((y) => rideOf(marks, y))).toEqual([0, 0, 0.5, 1, 1.5, 2, 2]);
  });

  it('rides the real course from Blanmont to Blanmont', () => {
    expect(rideAt(0)).toMatchObject({ km: 0, line: 0 });
    expect(rideAt(12).km).toBeCloseTo(ROUTE.totalKm);
    expect(rideAt(12).line).toBeCloseTo(1);
    expect(rideAt(99)).toEqual(rideAt(12));
    for (const [i, c] of ROUTE.controls.entries()) {
      expect(Math.hypot(rideAt(i).x - c.x, rideAt(i).y - c.y), c.name).toBeLessThan(0.6);
      expect(rideAt(i).km).toBeCloseTo(c.km);
    }
  });

  it('draws legs that follow each other', () => {
    expect(ROUTE.legs).toHaveLength(12);
    ROUTE.legs.slice(1).forEach((leg, i) => {
      const end = ROUTE.legs[i].at(-1)!;
      expect(Math.hypot(leg[0][0] - end[0], leg[0][1] - end[1]), `leg ${i + 1}`).toBeLessThan(0.6);
    });
    expect(legPath(99)).toBe('');
    expect(coursePath()).toMatch(/^M[\d. ]+L/);
    expect(pointOnLeg(0, 2)).toEqual(pointOnLeg(0, 1));
  });

  it('climbs about what the header says', () => {
    const climb = ROUTE.legs.reduce((sum, _, i) => sum + climbOf(i), 0);
    expect(Math.abs(climb - ROUTE.climb)).toBeLessThan(ROUTE.climb * 0.12);
    for (const [, y] of profileLine(0, ROUTE.totalKm, 100, 50)) expect(y >= 0 && y <= 50).toBe(true);
  });

  it('keeps the loop in the frame', () => {
    expect(cameraOn(80, 20, 90, 100)).toBe(55);
    expect(cameraOn(21, 20, 90, 30)).toBe(35);
    expect(cameraOn(60, 20, 90, 30)).toBe(60);
    expect(cameraOn(89, 20, 90, 30)).toBe(75);
  });
});

describe('« Comment faire… »', () => {
  const first = (q: string): string | undefined => searchHowTos(q, HOWTOS)[0]?.id;

  it('answers in the words of the person', () => {
    expect(searchHowTos('', HOWTOS)).toHaveLength(HOWTOS.length);
    expect(first('Maillots')).toBe('maillot');
    expect(first('garmin')).toBe('gps');
    expect(first('mot de passe')).toBe('mot-de-passe');
    expect(first('comment annuler')).toBe('changer-davis');
    expect(first('iphone')).toBe('installer');
    expect(first('téléphone perdu')).toBeUndefined();
    expect(first('ACCIDENT')).toBeDefined();
    expect(searchHowTos('zzz', HOWTOS)).toEqual([]);
  });
});

describe('the review', () => {
  const [a, b] = MISSIONS[0].questions;
  const progress: BrevetProgress = {
    stamps: {},
    cards: { [a.id]: { box: 2, due: '2027-01-09' }, [b.id]: { box: 0, due: '2027-01-20' }, disparue: { box: 0, due: '2027-01-01' } },
  };

  it('asks what is due and still exists, a few at a time', () => {
    expect(dueQuestions(bankOf(MISSIONS), progress, TODAY).map((q) => q.id)).toEqual([a.id]);
    expect(dueQuestions(bankOf(MISSIONS), progress, TODAY)[0].mission.id).toBe(MISSIONS[0].id);
    const many = Object.fromEntries(MISSIONS.flatMap((m) => m.questions).map((q) => [q.id, { box: 0, due: TODAY }]));
    expect(dueQuestions(bankOf(MISSIONS), { stamps: {}, cards: many }, TODAY)).toHaveLength(SITTING);
  });

  it('offers the least known first to who wants more', () => {
    expect(knownQuestions(bankOf(MISSIONS), progress).map((q) => q.id)).toEqual([b.id, a.id]);
  });
});

describe('« Pour de vrai »', () => {
  const nothing: RealFacts = { profile: {}, hasRealPhoto: false, answeredPoll: false, checkedIn: false, reviewed: false, notified: false, installable: true };

  it('starts empty and ticks what the club knows', () => {
    expect(realStepsOf(nothing).every((s) => !s.done)).toBe(true);
    const done = realStepsOf({ ...nothing, answeredPoll: true, notified: true }).filter((s) => s.done);
    expect(done.map((s) => s.id)).toEqual(['sondage', 'notifications']);
  });

  it('asks nothing the site cannot do', () => {
    const ids = realStepsOf({ ...nothing, notified: null, installable: false }).map((s) => s.id);
    expect(ids).not.toContain('notifications');
    expect(ids).not.toContain('app');
  });
});

describe('the administrators’ table', () => {
  it('lists who started, the last active first, and names the hardest control', () => {
    const table = pelotonRows(
      {
        a: { stamps: { pass: stamp(1), profil: stamp(3) }, cards: {} },
        b: { stamps: { pass: stamp(2, '2027-01-05T09:00:00.000Z') }, cards: {}, exam: { passedAt: '2027-01-06T09:00:00.000Z', score: 90 } },
        looked: { stamps: {}, cards: {}, inviteHidden: true },
        gone: { stamps: { pass: stamp() }, cards: {} },
      },
      new Map([['a', 'Ana'], ['b', 'Bob'], ['looked', 'Lou']])
    );
    expect(table.rows.map((r) => r.id)).toEqual(['b', 'a']);
    expect(table.rows[0]).toMatchObject({ stamps: 1, score: 90, last: '2027-01-06T09:00:00.000Z' });
    expect(table.arrived).toBe(1);
    expect(table.hardest).toBe('Se faire pointer au départ');
    expect(pelotonRows({}, new Map())).toEqual({ rows: [], arrived: 0, hardest: null });
  });
});
