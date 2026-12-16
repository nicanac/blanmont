/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import SondageLoading from '@/app/sondage/loading';
import { SkeletonBlock, SkeletonLine, SkeletonMap, SkeletonRegion } from '@/app/components/carte/SheetSkeleton';

describe('SondageLoading (route skeleton)', () => {
  afterEach(() => vi.useRealTimers());

  it('prints the real poll cartouche: title, sheet name and this weekend\'s slots', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-16T10:00:00Z')); // a Wednesday in winter
    render(<SondageLoading />);
    expect(screen.getByRole('heading', { level: 1, name: 'Votre week-end à vélo' })).toBeDefined();
    const legend = document.querySelector('[data-slot="sheet-legend"]') as HTMLElement;
    // Winter weekend: no Saturday morning slot (#297), Absents last.
    expect(within(legend).queryByText('Samedi matin')).toBeNull();
    expect(within(legend).getByText('Absents')).toBeDefined();
  });

  it('keeps the weekend that started on Saturday when it is Sunday', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-07-05T08:00:00Z')); // Sunday, summer
    render(<SondageLoading />);
    const legend = document.querySelector('[data-slot="sheet-legend"]') as HTMLElement;
    expect(within(legend).getByText('Samedi matin')).toBeDefined();
  });

  it('is one busy region with a screen-reader sentence and decorative placeholders', () => {
    const { container } = render(<SondageLoading />);
    const busy = container.querySelectorAll('[aria-busy="true"]');
    expect(busy).toHaveLength(1);
    expect(screen.getByText('Chargement du sondage…').className).toContain('sr-only');
    const placeholders = container.querySelectorAll('.skeleton-line, .skeleton-block');
    expect(placeholders.length).toBeGreaterThan(10);
    placeholders.forEach((el) => expect(el.getAttribute('aria-hidden')).toBe('true'));
  });
});

describe('SheetSkeleton pieces', () => {
  it('render decorative placeholders inside a busy region', () => {
    const { container } = render(
      <SkeletonRegion label="Chargement…">
        <SkeletonLine className="w-1/2" />
        <SkeletonBlock className="h-11" />
        <SkeletonMap className="h-56" />
      </SkeletonRegion>
    );
    const region = container.firstElementChild as HTMLElement;
    expect(region.getAttribute('aria-busy')).toBe('true');
    expect(region.className).toContain('sheet-skeleton');
    expect(container.querySelector('.skeleton-line.w-1\\/2')).not.toBeNull();
    expect(container.querySelector('.skeleton-block.block.h-11')).not.toBeNull();
    // The map placeholder carries the territory's contour lines.
    expect(container.querySelector('.skeleton-map .carte-layer.carte-relief')).not.toBeNull();
  });
});
