import { describe, it, expect } from 'vitest';
import { isGenericTraceName, suggestTraceName } from '@/app/features/import/traceName';

describe('isGenericTraceName', () => {
  it.each([
    'COURSE_440063455',
    'activity_18273645',
    'Track',
    '12345',
    '',
    '   ',
    '2026-11-30',
    '20261130_081245',
    'Garmin Activity 123',
    'Komoot Tour 987',
    'Parcours Garmin importé',
    'Morning Ride',
    'Sortie vélo le matin',
  ])('flags « %s » as an id, not a name', (name) => {
    expect(isGenericTraceName(name)).toBe(true);
  });

  it.each(['Blanmont Namur', 'NordEst_Tirlemont_105km', 'Boucle des Lacs de l’Eau d’Heure', 'Tour du Brabant 2026'])(
    'keeps « %s »',
    (name) => {
      expect(isGenericTraceName(name)).toBe(false);
    }
  );
});

describe('suggestTraceName', () => {
  it('keeps a meaningful name, trimmed', () => {
    expect(suggestTraceName('  Blanmont Namur ', { distanceKm: 87, direction: 'South-East' })).toBe('Blanmont Namur');
  });

  it('builds the name from direction and distance for a device id', () => {
    expect(suggestTraceName('COURSE_440063455', { distanceKm: 116.4, direction: 'South-East' })).toBe('Parcours Sud-Est · 116 km');
    expect(suggestTraceName('COURSE_440063455', { distanceKm: 116.4, direction: 'Nord-Ouest' })).toBe('Parcours Nord-Ouest · 116 km');
  });

  it('falls back to the distance, then to a plain name', () => {
    expect(suggestTraceName('Morning Ride', { distanceKm: 62.6 })).toBe('Parcours de 63 km');
    expect(suggestTraceName('Morning Ride', { distanceKm: 0, direction: 'North' })).toBe('Parcours Nord');
    expect(suggestTraceName('', { distanceKm: 0 })).toBe('Nouveau parcours');
  });
});
