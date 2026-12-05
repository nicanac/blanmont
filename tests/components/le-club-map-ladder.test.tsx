// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PACE_GROUPS } from '@/app/constants/cycling';
import { PaceLadder } from '@/app/le-club/PaceLadder';
import { MeetingPointMap } from '@/app/components/carte/MeetingPointMap';
import { DEPARTURE_POINT } from '@/app/components/carte/territory';

describe('PaceLadder', () => {
  it('reads every road group in words and draws one rung per group', () => {
    const { container } = render(<PaceLadder groups={PACE_GROUPS} label={(id) => id} />);
    expect(
      screen.getByRole('img', {
        name: 'Allures des groupes, en km/h : A plus de 30 km/h, B de 25 à 28 km/h, BC de 24 à 27 km/h, C moins de 25 km/h',
      })
    ).toBeInTheDocument();
    expect(container.querySelectorAll('[data-rung]')).toHaveLength(4);
    // Open ends run dashed to the axis edge.
    expect(container.querySelector('[data-rung="A"] [data-open="high"]')).not.toBeNull();
    expect(container.querySelector('[data-rung="C"] [data-open="low"]')).not.toBeNull();
    expect(container.querySelector('[data-rung="B"] [data-open]')).toBeNull();
    expect(screen.getByText(/B et BC de 25 à 27/)).toBeInTheDocument();
  });

  it('uses the configured group names', () => {
    render(<PaceLadder groups={PACE_GROUPS} label={(id) => (id === 'BC' ? 'GR3' : id)} />);
    expect(screen.getByText('GR3')).toBeInTheDocument();
  });

  it('draws nothing without a pace group', () => {
    const { container } = render(<PaceLadder groups={[{ id: 'VTT', speed: 'Sentiers' }]} label={(id) => id} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('MeetingPointMap', () => {
  it('names the square and keeps a directions link out', () => {
    render(<MeetingPointMap />);
    expect(screen.getByRole('img', { name: new RegExp(`Plan du point de rendez-vous : ${DEPARTURE_POINT.name}`) })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Itinéraire sur OpenStreetMap/ });
    expect(link).toHaveAttribute('href', DEPARTURE_POINT.osmUrl);
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });
});
