/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { HeartbeatLoader, HeartbeatMark } from '@/app/components/brand/HeartbeatLoader';
import RootLoading from '@/app/loading';
import CalendarLoading from '@/app/calendrier/loading';
import SondageLoading from '@/app/sondage/loading';
import BlogLoading from '@/app/blog/loading';
import MembersLoading from '@/app/members/loading';
import TracesLoading from '@/app/traces/loading';

describe('HeartbeatLoader (app/components/brand/HeartbeatLoader.tsx)', () => {
  it('announces a busy status with the default French label', () => {
    render(<HeartbeatLoader />);
    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-busy')).toBe('true');
    expect(status.textContent).toContain('Chargement…');
  });

  it('accepts a custom label and the inline layout', () => {
    render(<HeartbeatLoader label="Chargement des parcours…" layout="inline" />);
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('Chargement des parcours…');
    expect(status.className).not.toContain('min-h-[60vh]');
  });

  it('draws the app icon: a heart contour plus a pulse trace, hidden from assistive tech', () => {
    const { container } = render(<HeartbeatMark />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('viewBox')).toBe('10 28 236 236');
    expect(container.querySelector('.heartbeat-beat')).not.toBeNull();
    const trace = container.querySelector('.heartbeat-trace');
    expect(trace?.getAttribute('pathLength')).toBe('1');
  });

  it('is what the root loading boundary renders', () => {
    render(<RootLoading />);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(document.querySelector('.heartbeat-trace')).not.toBeNull();
  });

  it.each([
    ['calendrier', CalendarLoading, 'Chargement du calendrier…'],
    ['sondage', SondageLoading, 'Chargement du sondage…'],
    ['blog', BlogLoading, 'Chargement des articles…'],
    ['members', MembersLoading, 'Chargement des membres…'],
    ['traces', TracesLoading, 'Chargement des parcours…'],
  ])('is the loading state of /%s, not a skeleton of another layout', (_route, Loading, label) => {
    render(<Loading />);
    expect(screen.getByRole('status').textContent).toContain(label);
    expect(document.querySelector('.heartbeat-trace')).not.toBeNull();
    expect(document.querySelector('.neatline')).toBeNull();
  });
});
