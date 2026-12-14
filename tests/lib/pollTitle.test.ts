import { describe, it, expect } from 'vitest';
import { humanizePollTitle, weekendPollTitle } from '@/app/lib/pollTitle';

describe('weekendPollTitle', () => {
  it('reads like the club speaks, with no ISO date and no English « Weekend »', () => {
    expect(weekendPollTitle('2026-11-28', 'Blanmont')).toBe(
      'Sortie du samedi 28 novembre · Blanmont'
    );
  });
  it('writes the first of the month as a plain numeral', () => {
    expect(weekendPollTitle('2026-08-01', 'Walhain')).toBe('Sortie du samedi 1 août · Walhain');
  });
  it('drops the place when there is none', () => {
    expect(weekendPollTitle('2026-07-11')).toBe('Sortie du samedi 11 juillet');
    expect(weekendPollTitle('2026-07-11', '  ')).toBe('Sortie du samedi 11 juillet');
  });
});

describe('humanizePollTitle', () => {
  it('turns a stored title into member-facing French (#303)', () => {
    expect(humanizePollTitle('Sortie du Weekend - 2026-11-28 (Blanmont)')).toBe(
      'Sortie du week-end · 28 novembre (Blanmont)'
    );
  });
});

describe('humanizePollTitle with a stored dash', () => {
  it('prints a dashed place separator as « · »', () => {
    expect(humanizePollTitle('Sortie du samedi 19 décembre · Blanmont')).toBe(
      'Sortie du samedi 19 décembre · Blanmont'
    );
  });
});
