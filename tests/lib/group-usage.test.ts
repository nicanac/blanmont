import { describe, expect, it } from 'vitest';
import { countGroupUsage } from '@/app/lib/firebase/group-settings';
import type { RosterMember } from '@/app/lib/carre-vert-attendance';

const member = (id: string, name: string, preferredGroup?: string): RosterMember =>
  ({ id, name, preferredGroup }) as RosterMember;

describe('countGroupUsage', () => {
  it('counts a member and their Carré Vert entry as one person', () => {
    const usage = countGroupUsage(
      [
        { id: 'e1', name: 'Léa Martin', group: 'B' },
        { id: 'e2', name: 'Ancien Membre', group: 'B' },
        { id: 'e3', name: 'Synchro', group: 'ALL' },
      ],
      [member('m1', 'Lea MARTIN', 'B'), member('m2', 'Tom Neuf', 'C'), member('m3', 'Sans Groupe')]
    );
    expect(usage).toEqual({ B: { code: 'B', count: 2 }, C: { code: 'C', count: 1 } });
  });

  it('keeps a code still in use on one side only', () => {
    const usage = countGroupUsage([{ id: 'e1', name: 'Léa Martin', group: 'A-' }], [member('m1', 'Léa Martin', 'A')]);
    expect(usage['A-']?.count).toBe(1);
    expect(usage.A?.count).toBe(1);
  });
});
