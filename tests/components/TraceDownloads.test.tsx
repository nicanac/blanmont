/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import TraceDownloads, { traceGroup } from '@/app/components/home/TraceDownloads';

const renamed: Record<string, string> = { A: 'GR1', B: 'GR2', BC: 'GR3', C: 'GR4', VTT: 'VTT' };
const label = (code: string): string => renamed[code] ?? code;

describe('traceGroup (app/components/home/TraceDownloads.tsx)', () => {
  it('matches a trace to its pace group by configured name or code', () => {
    expect(traceGroup('GR1', label)).toBe('A');
    expect(traceGroup(' gr3 ', label)).toBe('BC');
    expect(traceGroup('VTT', label)).toBe('VTT');
    expect(traceGroup('b', label)).toBe('B');
  });

  it('leaves traces named by distance, or unnamed, without a group', () => {
    expect(traceGroup('110 km', label)).toBeNull();
    expect(traceGroup('', label)).toBeNull();
  });
});

describe('TraceDownloads (app/components/home/TraceDownloads.tsx)', () => {
  it('prints one segment per trace, each with the full download name', () => {
    render(
      <TraceDownloads
        traces={[
          { index: 0, href: '/api/trace/evt-1', title: 'A' },
          { index: 1, href: '/api/trace/evt-1?t=1', title: '110 km' },
        ]}
      />
    );

    const group = screen.getByRole('group', { name: 'Traces GPX' });
    const links = within(group).getAllByRole('link');
    expect(links).toHaveLength(2);

    const first = screen.getByRole('link', { name: 'Télécharger la trace GPX · A' });
    expect(first.getAttribute('href')).toBe('/api/trace/evt-1');
    expect(first.textContent).toBe('A');
    // A group's trace carries the group's road symbol; a distance does not.
    expect(first.querySelector('svg')).not.toBeNull();
    const second = screen.getByRole('link', { name: 'Télécharger la trace GPX · 110 km' });
    expect(second.getAttribute('href')).toBe('/api/trace/evt-1?t=1');
    expect(second.querySelector('svg')).toBeNull();
  });

  it('keeps the group as tall as the action beside it and lets its segments share a stretch', () => {
    render(
      <TraceDownloads
        traces={[
          { index: 0, href: '/api/trace/evt-1', title: 'GR1' },
          { index: 1, href: '/api/trace/evt-1?t=1', title: 'GR2' },
        ]}
        className="grow"
      />
    );

    const group = screen.getByRole('group', { name: 'Traces GPX' });
    expect(group).toHaveClass('grow');
    // The group's 1px border wraps its cells: they are 2px under the action's 44px / 48px.
    const key = group.querySelector('[aria-hidden="true"]');
    expect(key).toHaveClass('min-h-[2.625rem]', 'lg:min-h-[2.875rem]');
    expect(key).not.toHaveClass('grow');
    for (const segment of within(group).getAllByRole('link')) {
      expect(segment).toHaveClass(
        'min-h-[2.625rem]',
        'lg:min-h-[2.875rem]',
        'grow',
        'justify-center'
      );
      expect(segment).not.toHaveClass('min-h-11');
    }
  });

  it('keeps a lone "GPX" link at the action height, its own border included', () => {
    render(<TraceDownloads traces={[{ index: 0, href: '/api/trace/evt-1', title: '' }]} />);
    const link = screen.getByRole('link', { name: 'Télécharger la trace GPX' });
    expect(link).toHaveClass('min-h-11', 'lg:min-h-12', 'justify-center');
  });

  it('shows a single "GPX" link for a ride with one unnamed trace', () => {
    render(<TraceDownloads traces={[{ index: 0, href: '/api/trace/evt-1', title: '' }]} />);

    expect(screen.queryByRole('group')).toBeNull();
    const link = screen.getByRole('link', { name: 'Télécharger la trace GPX' });
    expect(link.textContent?.trim()).toBe('GPX');
    expect(link.getAttribute('target')).toBeNull();
  });

  it('renders nothing when the ride has no trace', () => {
    const { container } = render(<TraceDownloads traces={[]} />);
    expect(container.innerHTML).toBe('');
  });
});
