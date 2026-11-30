import { describe, expect, it } from 'vitest';
import { buildGpx, gpxFileName, interpolateElevation } from '@/app/lib/gpx-build';

describe('buildGpx', () => {
  it('writes one track point per [lon, lat] pair', () => {
    const gpx = buildGpx('Boucle', [
      [4.7, 50.6],
      [4.8, 50.7],
    ]);
    expect(gpx).toContain('<trkpt lat="50.6" lon="4.7">');
    expect(gpx).toContain('<trkpt lat="50.7" lon="4.8">');
  });

  it('escapes XML characters in the track name', () => {
    expect(buildGpx('A & <B>', [])).toContain('<name>A &amp; &lt;B&gt;</name>');
  });

  it('writes the elevation only when the point has a finite number', () => {
    expect(buildGpx('Boucle', [[4.7, 50.6, 123.7]])).toContain(
      '<trkpt lat="50.6" lon="4.7"><ele>123.7</ele></trkpt>'
    );
    expect(buildGpx('Boucle', [[4.7, 50.6, Number.NaN]])).toContain(
      '<trkpt lat="50.6" lon="4.7"></trkpt>'
    );
  });
});

describe('interpolateElevation', () => {
  it('interpolates [distKm, eleM] profile values along [lon, lat] track points', () => {
    const enriched = interpolateElevation(
      [
        [4.6, 50.6],
        [4.65, 50.6],
        [4.7, 50.6],
      ],
      [
        [0, 100],
        [10, 200],
      ]
    );
    expect(enriched[0][2]).toBe(100);
    expect(enriched[1][2]).toBe(150);
    expect(enriched[2][2]).toBe(200);
  });
});

describe('gpxFileName', () => {
  it('turns a course name into an ASCII .gpx file name', () => {
    expect(gpxFileName('NordEst Tirlemont 105km')).toBe('nordest-tirlemont-105km.gpx');
    expect(gpxFileName('Côte de Thy-le-Château')).toBe('cote-de-thy-le-chateau.gpx');
    expect(gpxFileName('  ')).toBe('trace.gpx');
  });
});
