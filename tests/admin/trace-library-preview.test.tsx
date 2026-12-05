/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TracesLibraryTable from '@/app/admin/traces/components/TracesLibraryTable';
import {
  relativeProfile,
  withRoutePreview,
  type TraceLibraryRow,
} from '@/app/admin/traces/components/trace-library';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// Two points around Blanmont (encoded polyline, precision 5), as in the kit test.
const LINE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

const base: TraceLibraryRow = {
  id: 't1',
  name: 'Boucle de Perwez',
  route: 'Blanmont → Perwez',
  distanceKm: 72,
  elevationM: 540,
  terrain: 'Route',
  status: 'done',
};

describe('trace library route preview', () => {
  it('adds the slim polyline and profile, and nothing when the trace has none', () => {
    expect(withRoutePreview(base, { polyline: LINE, elevationSpark: [120, 160, 140] })).toEqual({
      ...base,
      polyline: LINE,
      elevationSpark: [120, 160, 140],
    });
    expect(withRoutePreview(base, {})).toEqual(base);
    expect(withRoutePreview(base, { elevationSpark: [120] })).toEqual(base);
  });

  it('draws a profile from its low point', () => {
    expect(relativeProfile([120.4, 160, 140])).toEqual([0, 40, 20]);
    expect(relativeProfile([])).toEqual([]);
  });

  it('shows a route thumbnail and a profile sparkline per row, an empty frame without a track', () => {
    const { container } = render(
      <TracesLibraryTable
        rows={[
          withRoutePreview(base, { polyline: LINE, elevationSpark: [120, 160, 140] }),
          { ...base, id: 't2', name: 'Sans tracé' },
        ]}
      />
    );
    // The thumbnail is decorative: the name is printed beside it.
    const thumbs = Array.from(container.querySelectorAll('svg')).filter(
      (svg) => svg.getAttribute('viewBox') === '0 0 56 40'
    );
    expect(thumbs).toHaveLength(1);
    expect(thumbs[0]).toHaveAttribute('aria-hidden', 'true');
    expect(
      screen.getByRole('img', { name: 'Profil d’altitude de Boucle de Perwez' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Profil d’altitude de Sans tracé' })).toBeNull();
  });
});
