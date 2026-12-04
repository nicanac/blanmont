/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ElevationLine, RoutePlate, elevationPaths, routeFacts } from '@/app/components/carte/RoutePlate';

// Three points around Blanmont.
const POLYLINE = '_ywsHagi[?_ibE_ibE?';

describe('RoutePlate', () => {
  it('writes the facts with the climb only when known', () => {
    expect(routeFacts({ distanceKm: 112.4, elevationM: 1140 })).toBe('112 km · 1\u202f140 m D+');
    expect(routeFacts({ distanceKm: 64 })).toBe('64 km');
  });

  it('draws the elevation line in its frame and keeps a flat ride low', () => {
    const paths = elevationPaths([
      [0, 100],
      [10, 110],
    ]);
    expect(paths?.line).toBe('M0 23L100 17.5');
    expect(paths?.area.endsWith('L100 24L0 24Z')).toBe(true);
    expect(elevationPaths([[0, 100]])).toBeNull();
    expect(elevationPaths(undefined)).toBeNull();
  });

  it('prints the course, its elevation line and its facts', () => {
    const { container } = render(
      <RoutePlate
        route={{ name: 'Boucle', distanceKm: 80, elevationM: 600, polyline: POLYLINE, profile: [[0, 100], [80, 140]] }}
        caption="Parcours · samedi"
      />
    );
    expect(screen.getByRole('img', { name: 'Tracé « Boucle », 80 km · 600 m D+' })).toBeTruthy();
    expect(screen.getByText('Parcours · samedi')).toBeTruthy();
    expect(container.querySelectorAll('svg')).toHaveLength(2);
  });

  it('prints nothing for a polyline it cannot draw, and no line without elevation', () => {
    const { container } = render(<RoutePlate route={{ distanceKm: 10, polyline: '' }} />);
    expect(container.innerHTML).toBe('');
    const { container: line } = render(<ElevationLine profile={[]} />);
    expect(line.innerHTML).toBe('');
  });
});
