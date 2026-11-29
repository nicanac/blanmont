import { describe, it, expect } from 'vitest';
import polyline from '@mapbox/polyline';
import { polylineToShape } from '@/app/features/traces/lib/route-shape';

describe('polylineToShape', () => {
  it('fits a route inside the frame with its padding', () => {
    const encoded = polyline.encode([
      [50.62, 4.64],
      [50.7, 4.6],
      [50.66, 4.75],
    ]);
    const shape = polylineToShape(encoded, 400, 300, 24)!;
    const numbers = shape.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const xs = numbers.filter((_, i) => i % 2 === 0);
    const ys = numbers.filter((_, i) => i % 2 === 1);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(24);
    expect(Math.max(...xs)).toBeLessThanOrEqual(376);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(24);
    expect(Math.max(...ys)).toBeLessThanOrEqual(276);
    expect(shape.loop).toBe(false);
  });

  it('flags a loop and keeps long tracks light', () => {
    const points: [number, number][] = Array.from({ length: 2000 }, (_, i) => {
      const a = (i / 1999) * 2 * Math.PI;
      return [50.62 + 0.05 * Math.sin(a), 4.64 + 0.08 * Math.cos(a)];
    });
    const shape = polylineToShape(polyline.encode(points))!;
    expect(shape.loop).toBe(true);
    expect(shape.d.split('L').length).toBeLessThanOrEqual(402);
  });

  it('returns null for missing or degenerate input', () => {
    expect(polylineToShape(undefined)).toBeNull();
    expect(polylineToShape('')).toBeNull();
    expect(polylineToShape(polyline.encode([[50.62, 4.64]]))).toBeNull();
  });
});
