import { describe, expect, it } from 'vitest';
import {
  dueCards,
  EMPTY_PROGRESS,
  isEmptyProgress,
  levelFor,
  mergeProgress,
  nextDue,
  parseProgress,
  REVIEW_DAYS,
  withAnswer,
  withExam,
  withStamp,
  type BrevetProgress,
} from '@/app/lib/brevet/progress';

const DAY = new Date('2027-01-02T09:00:00Z');

describe('stamps', () => {
  it('ranks the help that was used', () => {
    expect([levelFor(6, 0), levelFor(6, 3), levelFor(6, 4)]).toEqual([3, 2, 1]);
  });

  it('keeps the first day and the better level', () => {
    const first = withStamp(EMPTY_PROGRESS, 'pass', 2, DAY);
    const later = new Date('2027-02-01T09:00:00Z');
    expect(withStamp(first, 'pass', 3, later).stamps.pass).toEqual({ doneAt: DAY.toISOString(), level: 3 });
    expect(withStamp(first, 'pass', 1, later).stamps.pass.level).toBe(2);
    expect(EMPTY_PROGRESS.stamps).toEqual({});
  });
});

describe('review', () => {
  it('moves a known question further away, one box at a time', () => {
    let p = withAnswer(EMPTY_PROGRESS, 'q', true, '2027-01-02');
    expect(p.cards.q).toEqual({ box: 0, due: '2027-01-03' });
    for (let box = 1; box < REVIEW_DAYS.length; box++) {
      const today = p.cards.q.due;
      p = withAnswer(p, 'q', true, today);
      expect(p.cards.q.box).toBe(box);
      expect((Date.parse(p.cards.q.due) - Date.parse(today)) / 86_400_000).toBe(REVIEW_DAYS[box]);
    }
    expect(withAnswer(p, 'q', true, p.cards.q.due).cards.q.box).toBe(REVIEW_DAYS.length - 1);
  });

  it('does not jump a box when the question is not due yet', () => {
    const p = withAnswer(EMPTY_PROGRESS, 'q', true, '2027-01-02');
    expect(withAnswer(p, 'q', true, '2027-01-02').cards.q.box).toBe(0);
  });

  it('brings a missed question back the next day, over the end of a year', () => {
    const p: BrevetProgress = { stamps: {}, cards: { q: { box: 4, due: '2026-12-31' } } };
    expect(withAnswer(p, 'q', false, '2026-12-31').cards.q).toEqual({ box: 0, due: '2027-01-01' });
  });

  it('lists what is due, the oldest first', () => {
    const p: BrevetProgress = {
      stamps: {},
      cards: { a: { box: 0, due: '2027-01-02' }, b: { box: 1, due: '2026-12-30' }, c: { box: 1, due: '2027-01-03' } },
    };
    expect(dueCards(p, '2027-01-02')).toEqual(['b', 'a']);
    expect(nextDue(p)).toBe('2026-12-30');
    expect(nextDue(EMPTY_PROGRESS)).toBeNull();
  });
});

describe('exam', () => {
  it('records a pass, a better score, never a lower one', () => {
    expect(withExam(EMPTY_PROGRESS, 70, DAY)).toBe(EMPTY_PROGRESS);
    const passed = withExam(EMPTY_PROGRESS, 80, DAY);
    const better = withExam(passed, 100, new Date('2027-03-01T00:00:00Z'));
    expect(better.exam).toEqual({ passedAt: DAY.toISOString(), score: 100 });
    expect(withExam(better, 90, DAY)).toBe(better);
  });
});

describe('two devices', () => {
  const phone: BrevetProgress = {
    stamps: { pass: { doneAt: '2027-01-01T10:00:00.000Z', level: 1 } },
    cards: { q: { box: 2, due: '2027-01-09' } },
    exam: { passedAt: '2027-01-05T10:00:00.000Z', score: 80 },
  };
  const computer: BrevetProgress = {
    stamps: {
      pass: { doneAt: '2027-01-03T10:00:00.000Z', level: 3 },
      profil: { doneAt: '2027-01-02T10:00:00.000Z', level: 2 },
    },
    cards: { q: { box: 1, due: '2027-01-04' } },
    exam: { passedAt: '2027-01-08T10:00:00.000Z', score: 90 },
    inviteHidden: true,
  };

  it('never lose what was earned, in either order', () => {
    const merged = {
      stamps: {
        pass: { doneAt: '2027-01-01T10:00:00.000Z', level: 3 },
        profil: { doneAt: '2027-01-02T10:00:00.000Z', level: 2 },
      },
      cards: { q: { box: 2, due: '2027-01-09' } },
      exam: { passedAt: '2027-01-05T10:00:00.000Z', score: 90 },
      inviteHidden: true,
    };
    expect(mergeProgress(phone, computer)).toEqual(merged);
    expect(mergeProgress(computer, phone)).toEqual(merged);
    expect(mergeProgress(EMPTY_PROGRESS, phone)).toEqual(phone);
  });
});

describe('reading a stored progress', () => {
  it('leaves out what is not one', () => {
    for (const bad of [null, 'x', 12, [], { stamps: 'x', cards: [] }]) expect(isEmptyProgress(parseProgress(bad))).toBe(true);
    expect(
      parseProgress({
        stamps: { pass: { doneAt: '2027-01-01T10:00:00Z', level: 3, extra: 1 }, bad: { doneAt: 'hier', level: 3 }, worse: { doneAt: '2027-01-01', level: 7 }, 'A/B': { doneAt: '2027-01-01', level: 1 } },
        cards: { q: { box: 1, due: '2027-01-01' }, r: { box: 9, due: '2027-01-01' }, s: { box: 1, due: 'demain' } },
        exam: { passedAt: '2027-01-01T10:00:00Z', score: 40 },
        inviteHidden: 'oui',
        admin: true,
      })
    ).toEqual({ stamps: { pass: { doneAt: '2027-01-01T10:00:00Z', level: 3 } }, cards: { q: { box: 1, due: '2027-01-01' } } });
  });

  it('reads back what it writes', () => {
    const p = withExam(withAnswer(withStamp(EMPTY_PROGRESS, 'pass', 3, DAY), 'q', true, '2027-01-02'), 90, DAY);
    expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('refuses to store an endless list', () => {
    const cards = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`q${i}`, { box: 0, due: '2027-01-01' }]));
    expect(Object.keys(parseProgress({ cards }).cards)).toHaveLength(300);
  });
});
