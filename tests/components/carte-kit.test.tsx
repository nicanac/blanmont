// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SegmentBar, segmentShares } from '@/app/components/carte/SegmentBar';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import { HeatGrid } from '@/app/components/carte/HeatGrid';
import { RouteThumb } from '@/app/components/carte/RouteThumb';
import { Sparkline } from '@/app/components/carte/Sparkline';
import { DeltaChip } from '@/app/components/carte/DeltaChip';

// Two points around Blanmont (encoded polyline, precision 5): a one-way route.
const LINE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

describe('SegmentBar', () => {
  it('rounds shares to whole percents that add up to 100', () => {
    expect(segmentShares([2, 1])).toEqual([67, 33]);
    expect(segmentShares([0, 0])).toEqual([0, 0]);
    expect(segmentShares([3, 1]).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('gives equal values the same share, even when the total stays under 100', () => {
    expect(segmentShares([1, 1, 1])).toEqual([33, 33, 33]);
    // Two routes with 4 votes each, one with 3.
    const [a, b, c] = segmentShares([4, 4, 3]);
    expect(a).toBe(b);
    expect(a).toBeGreaterThan(c);
  });

  it('reads every non-empty share in words and draws one rect per share', () => {
    const { container } = render(
      <SegmentBar
        label="Votes"
        legend
        segments={[
          { key: 'a', label: 'Parcours A', value: 6, ink: 'brand' },
          { key: 'b', label: 'Parcours B', value: 2, ink: 'hydro' },
          { key: 'c', label: 'Parcours C', value: 0, ink: 'vert' },
        ]}
      />
    );
    expect(screen.getByRole('img', { name: 'Votes : Parcours A 6 (75 %), Parcours B 2 (25 %)' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-segment]')).toHaveLength(2);
    expect(screen.getByText('Parcours A')).toBeInTheDocument();
    expect(screen.queryByText('Parcours C')).toBeNull();
  });

  it('says « aucun » when the whole is empty', () => {
    render(<SegmentBar label="Votes" segments={[{ key: 'a', label: 'A', value: 0, ink: 'brand' }]} />);
    expect(screen.getByRole('img', { name: 'Votes : aucun' })).toBeInTheDocument();
  });
});

describe('ProgressTick', () => {
  it('is a progressbar clamped to its range, with the reading given', () => {
    render(<ProgressTick value={14} max={10} label="Pointés" valueText="10 sur 10" />);
    const bar = screen.getByRole('progressbar', { name: 'Pointés' });
    expect(bar).toHaveAttribute('aria-valuenow', '10');
    expect(bar).toHaveAttribute('aria-valuemax', '10');
    expect(bar).toHaveAttribute('aria-valuetext', '10 sur 10');
  });
});

describe('HeatGrid', () => {
  it('is a table with headers, a count per cell and a reading per cell', () => {
    const data: Record<string, number> = { 'sam:A': 4, 'sam:B': 0, 'dim:A': 1, 'dim:B': 2 };
    render(
      <HeatGrid
        caption="Inscrits par créneau et par groupe"
        rows={[
          { key: 'sam', label: 'Samedi' },
          { key: 'dim', label: 'Dimanche' },
        ]}
        cols={[
          { key: 'A', label: 'A' },
          { key: 'B', label: 'B' },
        ]}
        value={(r, c) => data[`${r}:${c}`] ?? 0}
        cellLabel={(r, c, n) => `${r.label} groupe ${c.label} : ${n} inscrits`}
      />
    );
    expect(screen.getByRole('table', { name: 'Inscrits par créneau et par groupe' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Samedi' })).toBeInTheDocument();
    expect(screen.getByText('Samedi groupe A : 4 inscrits')).toBeInTheDocument();
    expect(screen.getByText('Samedi groupe B : 0 inscrits')).toBeInTheDocument();
  });
});

describe('RouteThumb', () => {
  it('draws a named route, and nothing for an undrawable polyline', () => {
    const { container, rerender } = render(<RouteThumb polyline={LINE} name="Boucle de Perwez" />);
    expect(screen.getByRole('img', { name: 'Tracé de Boucle de Perwez' })).toBeInTheDocument();
    // One-way route: the finish dot is drawn.
    expect(container.querySelector('circle')).not.toBeNull();
    rerender(<RouteThumb polyline="" name="Vide" />);
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('Sparkline and DeltaChip (moved from the statistics page)', () => {
  it('puts rows on one shared scale with max', () => {
    render(<Sparkline values={[1, 2]} max={10} label="Saison" />);
    expect(screen.getByRole('img', { name: 'Saison' })).toBeInTheDocument();
  });

  it('carries the direction with an arrow', () => {
    render(<DeltaChip delta={{ current: 80, previous: 100, percent: -20 }} previousYear={2025} />);
    expect(screen.getByText('▼')).toBeInTheDocument();
  });
});

describe('HeatGrid dense', () => {
  it('drops the printed counts but keeps a reading per cell, as text and tooltip', () => {
    const { container } = render(
      <HeatGrid
        dense
        caption="Activité"
        rows={[{ key: 'lun', label: 'Lun', text: 'Lundi' }]}
        cols={[{ key: '0', label: '0', text: '0 h' }, { key: '1', label: '', text: '1 h' }]}
        value={(_r, c) => (c === '0' ? 3 : 0)}
      />
    );
    expect(screen.getByText('Lundi, 0 h : 3')).toBeInTheDocument();
    expect(container.querySelector('[title="Lundi, 1 h : 0"]')).not.toBeNull();
    expect(screen.queryByText('3')).toBeNull();
  });
});
