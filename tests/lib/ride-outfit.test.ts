import { describe, it, expect } from 'vitest';
import {
  adviseOutfit,
  bandFor,
  effectiveTemperature,
  rideHoursFromDistances,
  ridingChill,
  type RideConditions,
} from '@/app/lib/ride-outfit';

/** A dry, calm, overcast morning; each test changes what it is about. */
const ride = (over: Partial<RideConditions> = {}): RideConditions => ({
  tempStart: 15,
  tempMax: 15,
  tempMin: 15,
  feelsMin: 15,
  feelsMax: 15,
  windSpeed: 10,
  windGusts: 20,
  precipitationProb: 0,
  precipitationMm: 0,
  weatherCode: 3,
  uvMax: 1,
  dark: false,
  hours: 3,
  ...over,
});

const ids = (c: RideConditions, comfort?: 'frileux' | 'normal' | 'chaud') =>
  adviseOutfit(c, comfort).items.map((i) => i.id);

describe('effective temperature', () => {
  it('takes off the rider-made wind, more where it bites (5–10 °C)', () => {
    expect(ridingChill(15)).toBe(2);
    expect(ridingChill(7)).toBe(3);
    expect(effectiveTemperature(15)).toBe(13);
    expect(effectiveTemperature(7)).toBe(4);
  });

  it('shifts 3 °C each way with the comfort setting', () => {
    expect(effectiveTemperature(20, 'frileux')).toBe(15);
    expect(effectiveTemperature(20, 'chaud')).toBe(21);
  });

  it('maps temperatures onto the bands', () => {
    expect(bandFor(30)).toBe('canicule');
    expect(bandFor(18)).toBe('doux');
    expect(bandFor(12)).toBe('frais');
    expect(bandFor(0)).toBe('glacial');
    expect(bandFor(-4)).toBe('gel');
  });
});

describe('adviseOutfit', () => {
  it('dresses a summer ride light, with sun protection', () => {
    const a = adviseOutfit(ride({ feelsMin: 27, feelsMax: 30, tempMax: 28, weatherCode: 0, uvMax: 7 }));
    expect(a.band).toBe('chaud');
    expect(a.items.map((i) => i.id)).toEqual(
      expect.arrayContaining(['maillot-mc', 'cuissard', 'mitaines', 'lunettes-solaires', 'creme-solaire', 'bidons'])
    );
    expect(a.items.map((i) => i.id)).not.toContain('veste-hiver');
  });

  it('dresses a winter ride warm, hands and feet one band colder than the body', () => {
    const a = adviseOutfit(ride({ tempStart: 6, tempMin: 6, tempMax: 7, feelsMin: 7, feelsMax: 8 }));
    // 7 − 3 = 4 °C: "très froid" body, "glacial" hands and feet.
    expect(a.band).toBe('tres-froid');
    const got = a.items.map((i) => i.id);
    expect(got).toEqual(expect.arrayContaining(['veste-hiver', 'collant-thermique', 'gants-homard', 'couvre-chaussures']));
    expect(a.coverage.torse).toBeGreaterThanOrEqual(3);
    expect(a.coverage.mains).toBe(3);
  });

  it('marks the layers a warming ride no longer needs as removable', () => {
    const a = adviseOutfit(ride({ tempStart: 9, tempMin: 9, tempMax: 18, feelsMin: 9, feelsMax: 18 }));
    const removable = a.items.filter((i) => i.removable).map((i) => i.id);
    expect(removable.length).toBeGreaterThan(0);
    expect(removable).not.toContain('cuissard');
    expect(a.items.find((i) => i.removable)?.reason).toMatch(/au départ/);
  });

  it('keeps everything on when the temperature holds', () => {
    expect(adviseOutfit(ride()).items.some((i) => i.removable)).toBe(false);
  });

  it('adds a worn shell, dry feet and mudguards for a wet cold ride', () => {
    const a = adviseOutfit(ride({ feelsMin: 11, feelsMax: 12, precipitationProb: 80, precipitationMm: 3, weatherCode: 63 }));
    const shell = a.items.find((i) => i.id === 'veste-pluie');
    expect(shell?.mode).toBe('porter');
    expect(shell?.reason).toBe('Pluie 80 %');
    expect(a.items.map((i) => i.id)).toEqual(expect.arrayContaining(['couvre-chaussures', 'garde-boue', 'lunettes-claires']));
    expect(a.items.map((i) => i.id)).not.toContain('couvre-orteils');
    expect(a.shell).toContain('torse');
  });

  it('only packs the shell when a shower is possible on a mild day', () => {
    const a = adviseOutfit(ride({ feelsMin: 21, feelsMax: 23, precipitationProb: 45 }));
    expect(a.items.find((i) => i.id === 'veste-pluie')?.mode).toBe('emporter');
    expect(a.shell).toEqual([]);
  });

  it('adds a windproof front on a windy day without one', () => {
    const a = adviseOutfit(ride({ feelsMin: 19, feelsMax: 19, windSpeed: 32 }));
    const gilet = a.items.find((i) => i.id === 'gilet');
    expect(gilet?.mode).toBe('porter');
    expect(gilet?.reason).toBe('Vent 32 km/h');
  });

  it('asks for lights in the dark and warns about ice, storm and gusts', () => {
    const a = adviseOutfit(ride({ tempMin: 1, feelsMin: -2, feelsMax: 0, dark: true, weatherCode: 95, windGusts: 70 }));
    expect(ids(ride({ dark: true }))).toContain('eclairage');
    expect(a.alerts.map((x) => x.id)).toEqual(['verglas', 'orage', 'rafales']);
  });

  it('dresses a cold-natured member warmer than a warm one', () => {
    const c = ride({ feelsMin: 17, feelsMax: 17 });
    const cold = adviseOutfit(c, 'frileux');
    const warm = adviseOutfit(c, 'chaud');
    const layers = (a: typeof cold) => Object.values(a.coverage).reduce((s, n) => s + n, 0);
    expect(layers(cold)).toBeGreaterThan(layers(warm));
  });

  it('never lists an item twice and highlights at most three', () => {
    const a = adviseOutfit(ride({ feelsMin: 3, feelsMax: 4, precipitationProb: 90, precipitationMm: 4, windSpeed: 35, dark: true }));
    const list = a.items.map((i) => i.id);
    expect(new Set(list).size).toBe(list.length);
    expect(a.highlights.length).toBeLessThanOrEqual(3);
    expect(a.highlights[0]).toBe('Veste imperméable');
  });
});

describe('rideHoursFromDistances', () => {
  it('reads the longest distance at a group pace', () => {
    expect(rideHoursFromDistances('54 / 81 km')).toBe(3);
    expect(rideHoursFromDistances('Grand parcours 135 km')).toBe(5);
  });

  it('clamps and falls back', () => {
    expect(rideHoursFromDistances('20 km')).toBe(1.5);
    expect(rideHoursFromDistances('250 km')).toBe(6);
    expect(rideHoursFromDistances('')).toBe(3);
    expect(rideHoursFromDistances(undefined, 2)).toBe(2);
  });
});
