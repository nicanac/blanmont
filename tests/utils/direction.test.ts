import { describe, it, expect } from 'vitest';
import polylineCodec from '@mapbox/polyline';
import {
  bearingToDirection,
  computeDirectionFromCoords,
  computeDirectionFromPolyline,
  parseDirection,
} from '@/app/utils/direction';

describe('parseDirection', () => {
  it('reads French compass words, ignoring arrow glyphs', () => {
    expect(parseDirection('↗ Nord Ouest')).toEqual({
      code: 'NO',
      bearing: 315,
      label: 'Nord-Ouest',
    });
    expect(parseDirection('← Ouest')?.code).toBe('O');
    expect(parseDirection('↘ Sud Est')?.bearing).toBe(135);
    expect(parseDirection('Sud-Ouest')?.label).toBe('Sud-Ouest');
  });

  it('reads English compass words from imported routes', () => {
    expect(parseDirection('North')?.code).toBe('N');
    expect(parseDirection('south east')?.code).toBe('SE');
  });

  it('returns null for missing or unknown directions', () => {
    expect(parseDirection(undefined)).toBeNull();
    expect(parseDirection('')).toBeNull();
    expect(parseDirection('boucle')).toBeNull();
  });
});

describe('bearingToDirection & computeDirectionFromCoords', () => {
  it('maps compass bearings to all 8 canonical French octants including 360° wrap', () => {
    expect(bearingToDirection(0).label).toBe('Nord');
    expect(bearingToDirection(358).label).toBe('Nord');
    expect(bearingToDirection(-10).label).toBe('Nord');
    expect(bearingToDirection(44).label).toBe('Nord-Est');
    expect(bearingToDirection(90).label).toBe('Est');
    expect(bearingToDirection(135).label).toBe('Sud-Est');
    expect(bearingToDirection(180).label).toBe('Sud');
    expect(bearingToDirection(225).label).toBe('Sud-Ouest');
    expect(bearingToDirection(270).label).toBe('Ouest');
    expect(bearingToDirection(315).label).toBe('Nord-Ouest');
  });

  it('uses start→farthest turnaround for loops and start→end for point-to-point routes', () => {
    // Loop from Blanmont down south-west to Namur and back to Blanmont
    const loop = [
      [50.6231, 4.6422] as [number, number],
      [50.53, 4.56] as [number, number],
      [50.4674, 4.4694] as [number, number],
      [50.56, 4.58] as [number, number],
      [50.6231, 4.6422] as [number, number],
    ];
    expect(computeDirectionFromCoords(loop)?.label).toBe('Sud-Ouest');

    // Point-to-point from Blanmont east to Liège
    const pointToPoint = [
      [50.6231, 4.6422] as [number, number],
      [50.635, 5.1] as [number, number],
      [50.6326, 5.5797] as [number, number],
    ];
    expect(computeDirectionFromCoords(pointToPoint)?.label).toBe('Est');
  });

  it('returns null for tracks under 200m or with fewer than 2 valid points', () => {
    expect(computeDirectionFromCoords([])).toBeNull();
    expect(computeDirectionFromCoords([[50.6, 4.6]])).toBeNull();
    expect(
      computeDirectionFromCoords([
        [50.6231, 4.6422],
        [50.6235, 4.6425],
      ])
    ).toBeNull();
  });

  it('decodes encoded polylines into canonical directions', () => {
    const encoded = polylineCodec.encode([
      [50.6231, 4.6422],
      [50.49, 4.87],
      [50.6231, 4.6422],
    ]);
    expect(computeDirectionFromPolyline(encoded)?.label).toBe('Sud-Est');
    expect(computeDirectionFromPolyline('')).toBeNull();
  });
});
