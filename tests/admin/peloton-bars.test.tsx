// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { GroupRoadBars, PollSlotStrip, barPercent, GROUP_ROAD_BAR } from '@/app/admin/components/dashboard/PelotonBars';

describe('barPercent', () => {
  it('scales to the largest group, keeps a visible sliver, and is 0 for nobody', () => {
    expect(barPercent(5, 10)).toBe(50);
    expect(barPercent(10, 10)).toBe(100);
    expect(barPercent(1, 200)).toBe(2);
    expect(barPercent(0, 10)).toBe(0);
    expect(barPercent(3, 0)).toBe(0);
    expect(barPercent(12, 10)).toBe(100);
  });
});

describe('GroupRoadBars', () => {
  it('draws each group in its road ink and prints every count', () => {
    const { container } = render(
      <GroupRoadBars
        rows={[
          { code: 'A', name: 'Groupe A', pace: '32 km/h', count: 4 },
          { code: 'C', name: 'Groupe C', pace: '25 km/h', count: 2 },
          { code: 'VTT', name: 'VTT', pace: '', count: 0 },
        ]}
      />
    );
    const a = container.querySelector('[data-bar="A"]');
    expect(a?.getAttribute('class')).toBe(GROUP_ROAD_BAR.A);
    expect(a?.getAttribute('width')).toBe('100');
    // C is a cased road: outline in ink, paper inside.
    expect(container.querySelector('[data-bar="C"]')?.getAttribute('class')).toContain('stroke-ink');
    // Nobody in VTT: no bar, the count still reads 0.
    expect(container.querySelector('[data-bar="VTT"]')).toBeNull();
    const rows = screen.getAllByRole('listitem');
    expect(within(rows[2]).getByText('0')).toBeInTheDocument();
    // No class hides the bar on phones any more.
    expect(container.innerHTML).not.toContain('hidden sm:block');
  });

  it('never uses an inline style for the widths', () => {
    const { container } = render(<GroupRoadBars rows={[{ code: 'B', name: 'B', pace: '', count: 1 }]} />);
    expect(container.querySelector('[style]')).toBeNull();
  });
});

describe('PollSlotStrip', () => {
  it('lists the offered slots with their riders, in words for screen readers', () => {
    render(
      <PollSlotStrip
        weekendIsoDate="2026-12-05"
        counts={{ 'samedi-matin': 0, 'samedi-apres-midi': 5, 'dimanche-matin': 1 }}
        riders={6}
      />
    );
    const list = screen.getByRole('list', { name: 'Inscrits par créneau' });
    const items = within(list).getAllByRole('listitem');
    // Winter: no Saturday morning slot when nobody chose it.
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Samedi après-midi');
    expect(items[0]).toHaveTextContent('5 cyclistes');
    expect(items[1]).toHaveTextContent('1 cycliste');
  });

  it('keeps an out-of-season slot that still holds answers', () => {
    render(
      <PollSlotStrip
        weekendIsoDate="2026-12-05"
        counts={{ 'samedi-matin': 2, 'samedi-apres-midi': 0, 'dimanche-matin': 0 }}
        riders={2}
      />
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
});
