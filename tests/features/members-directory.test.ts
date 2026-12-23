import { describe, it, expect } from 'vitest';
import type { Member } from '@/app/types';
import { DEFAULT_GROUP_SETTINGS } from '@/app/constants/groups';
import {
  badgeRoles,
  directorySection,
  getInitials,
  groupCaptains,
  groupDirectory,
  isValidPhotoUrl,
  orderedRoleLabels,
} from '@/app/features/members/lib/directory';

const m = (id: string, role: string[]): Member => ({ id, name: id, role, bio: '', photoUrl: '' }) as Member;

describe('members directory', () => {
  it('puts each member once, in the highest section their roles give', () => {
    expect(directorySection(m('a', ['Président', 'Capitaine de Route']))).toBe('bureau');
    expect(directorySection(m('b', ['Vice Président', 'Admin']))).toBe('bureau');
    expect(directorySection(m('c', ['Admin', 'Secrétaire']))).toBe('bureau');
    expect(directorySection(m('d', ['Treasurer']))).toBe('bureau');
    expect(directorySection(m('e', ['Traceur', 'Admin', 'Capitaine de Route']))).toBe('capitaines');
    expect(directorySection(m('f', ['Resp. maillots']))).toBe('responsables');
    expect(directorySection(m('g', ['Admin', 'WebMaster']))).toBe('responsables');
  });

  it('leaves out members with no role but the plain membership', () => {
    expect(directorySection(m('h', ['Member']))).toBeNull();
    expect(directorySection(m('i', ['Membre', 'member']))).toBeNull();
    expect(directorySection(m('j', []))).toBeNull();
  });

  it('groups members and keeps the incoming order inside a section', () => {
    const directory = groupDirectory([
      m('pres', ['President']),
      m('cap1', ['Capitaine de Route']),
      m('plain', ['Member']),
      m('treas', ['Trésorier']),
      m('cal', ['Resp. Calendrier']),
      m('cap2', ['capitaine']),
    ]);
    expect(directory.bureau.map((x) => x.id)).toEqual(['pres', 'treas']);
    expect(directory.capitaines.map((x) => x.id)).toEqual(['cap1', 'cap2']);
    expect(directory.responsables.map((x) => x.id)).toEqual(['cal']);
  });

  it('orders the printed roles by importance, in French', () => {
    expect(orderedRoleLabels(['Capitaine de Route', 'Admin', 'Traceur'])).toEqual([
      'Administrateur',
      'Capitaine de Route',
      'Traceur',
    ]);
    expect(badgeRoles(['Member', 'Trésorier', 'Treasurer'])).toEqual(['Trésorier']);
  });

  it('prints first the post that puts the member in their section', () => {
    expect(orderedRoleLabels(['Admin', 'Capitaine de Route', 'Traceur'], 'capitaines')[0]).toBe('Capitaine de Route');
    expect(orderedRoleLabels(['Admin', 'Secrétaire'], 'bureau')).toEqual(['Secrétaire', 'Administrateur']);
    expect(orderedRoleLabels(['Admin', 'WebMaster'], 'responsables')).toEqual(['WebMaster', 'Administrateur']);
    expect(orderedRoleLabels(['Admin'], 'responsables')).toEqual(['Administrateur']);
  });

  it('initials and photo checks', () => {
    expect(getInitials('Dany Niset')).toBe('DN');
    expect(getInitials('Raphaël Coulonvaux')).toBe('RC');
    expect(getInitials('')).toBe('CC');
    expect(isValidPhotoUrl('https://placehold.co/400x400')).toBe(false);
    expect(isValidPhotoUrl('undefined')).toBe(false);
    expect(isValidPhotoUrl('https://res.cloudinary.com/x/image/upload/a.jpg')).toBe(true);
  });
});

describe('groupCaptains', () => {
  const rider = (name: string, role: string[], preferredGroup?: string): Member =>
    ({ ...m(name, role), name, ...(preferredGroup ? { preferredGroup } : {}) }) as Member;

  it('lists the first names of the captains of a group, from the members’ records', () => {
    const members = [
      rider('Zoé Exemple', ['Capitaine de Route'], 'B'),
      rider('Anne Exemple', ['Membre', 'captain'], 'B'),
      rider('Bruno Exemple', ['Capitaine de Route'], 'C'),
      rider('Claire Exemple', ['Membre'], 'B'),
      rider('Denis Exemple', ['Capitaine de Route']),
    ];
    expect(groupCaptains(members, 'B', DEFAULT_GROUP_SETTINGS)).toEqual(['Anne', 'Zoé']);
    expect(groupCaptains(members, 'Gravel', DEFAULT_GROUP_SETTINGS)).toEqual([]);
  });
});
