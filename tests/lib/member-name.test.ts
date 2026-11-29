import { describe, it, expect } from 'vitest';
import {
  composeMemberName,
  splitMemberName,
  memberNameParts,
  compareMembersByLastName,
} from '@/app/lib/member-name';

describe('member names (#362)', () => {
  it('composes the display name as "Prénom Nom"', () => {
    expect(composeMemberName('Lucien', 'Szustak')).toBe('Lucien Szustak');
    expect(composeMemberName('  Lucien ', ' Van  Den Broeck ')).toBe('Lucien Van Den Broeck');
    expect(composeMemberName('', 'Szustak')).toBe('Szustak');
    expect(composeMemberName(undefined, null)).toBe('');
  });

  it('splits a legacy full name: first word = Prénom, the rest = Nom', () => {
    expect(splitMemberName('Lucien Szustak')).toEqual({ firstName: 'Lucien', lastName: 'Szustak' });
    expect(splitMemberName('Jean Van Den Broeck')).toEqual({ firstName: 'Jean', lastName: 'Van Den Broeck' });
    expect(splitMemberName('Cher')).toEqual({ firstName: 'Cher', lastName: '' });
    expect(splitMemberName('')).toEqual({ firstName: '', lastName: '' });
  });

  it('prefers the stored parts over the guess', () => {
    expect(memberNameParts({ name: 'Szustak Lucien', firstName: 'Lucien', lastName: 'Szustak' })).toEqual({
      firstName: 'Lucien',
      lastName: 'Szustak',
    });
    expect(memberNameParts({ name: 'Lucien Szustak' })).toEqual({ firstName: 'Lucien', lastName: 'Szustak' });
  });

  it('sorts on Nom, then Prénom, ignoring case and accents', () => {
    const members = [
      { name: 'Zoé Dupont' },
      { name: 'Alain Chavée' },
      { name: 'Émile Chavee', firstName: 'Émile', lastName: 'Chavee' },
      { name: 'Adrien Delforge' },
      { name: 'Bob Abel' },
    ];
    expect([...members].sort(compareMembersByLastName).map((m) => m.name)).toEqual([
      'Bob Abel',
      'Alain Chavée',
      'Émile Chavee',
      'Adrien Delforge',
      'Zoé Dupont',
    ]);
  });
});
