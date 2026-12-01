/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

const getTrace = vi.hoisted(() => vi.fn());
vi.mock('@/app/lib/firebase', () => ({
  getTrace,
  getTraces: vi.fn(async () => []),
  getMembers: vi.fn(async () => []),
  getFeedbackForTrace: vi.fn(async () => []),
}));
vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _f, unoptimized: _u, priority: _p, ...props }: any) => <img src={src} alt={alt} {...props} />,
}));
// Client islands that read the session or load Leaflet: the page structure is what is under test.
vi.mock('@/app/features/traces/components/TraceInteractiveRoute', () => ({ default: () => <div data-testid="route" /> }));
vi.mock('@/app/features/traces/components/TraceSharePanel', () => ({ default: () => null }));
vi.mock('@/app/features/traces/components/BackToCatalogue', () => ({ default: () => null }));
vi.mock('@/app/traces/[id]/FeedbackForm', () => ({ default: () => <form aria-label="Avis" /> }));
vi.mock('@/app/traces/[id]/FeedbackList', () => ({ default: () => <p>Aucun avis pour l’instant.</p> }));
vi.mock('@/app/traces/[id]/AdminTraceTools', () => ({ default: () => null }));

import TraceDetailPage from '@/app/traces/[id]/page';

// A route with a stored GPX link only (no polyline, no inline GPX), like trace_01 in the audit.
const trace = {
  id: 'trace_01',
  name: 'Boucle de l’Orne et de la Thyle',
  distance: 72.4,
  elevation: 610,
  description: 'Une boucle roulante au sud de Blanmont.',
  gpxUrl: 'https://files.cc-blanmont.be/trace_01.gpx',
  mapUrl: 'https://www.komoot.com/tour/123456',
};

async function renderPage(): Promise<void> {
  getTrace.mockResolvedValue(trace);
  render(await TraceDetailPage({ params: Promise.resolve({ id: 'trace_01' }) }));
}

describe('Route sheet page (#315)', () => {
  it('offers the GPX download from a stored gpxUrl', async () => {
    await renderPage();
    const link = screen.getByRole('link', { name: /Télécharger le GPX/i });
    expect(link).toHaveAttribute('href', '/api/traces/trace_01/gpx');
  });

  it('prints the description and the map link once', async () => {
    await renderPage();
    expect(screen.getAllByText(trace.description)).toHaveLength(1);
    const mapLinks = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.includes('komoot.com'));
    expect(mapLinks).toHaveLength(1);
  });

  it('keeps the heading order h1 then h2 with no level skipped', async () => {
    await renderPage();
    const levels = screen.getAllByRole('heading').map((h) => Number(h.tagName.slice(1)));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Boucle de l’Orne et de la Thyle');
    levels.reduce((previous, level) => {
      expect(level).toBeLessThanOrEqual(previous + 1);
      return level;
    }, 0);
  });
});
