/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import GpxLink from '@/app/components/ui/GpxLink';

describe('GpxLink (app/components/ui/GpxLink.tsx, #314)', () => {
  it('is an outline button with the download icon and the full label', () => {
    render(<GpxLink href="/api/traces/t1/gpx" download="boucle.gpx" />);
    const link = screen.getByRole('link', { name: 'Télécharger le GPX' });
    expect(link).toHaveAttribute('href', '/api/traces/t1/gpx');
    expect(link).toHaveAttribute('download', 'boucle.gpx');
    expect(link).toHaveTextContent('Télécharger le GPX');
    expect(link.querySelector('svg')).not.toBeNull();
    // Button look (outline), never red text.
    expect(link.className).toContain('border-ink');
    expect(link.className).not.toContain('text-brand');
  });

  it('prints "GPX" in dense lists while the accessible name stays whole', () => {
    render(<GpxLink href="/api/trace/e1" compact aria-label="Télécharger le GPX · GR1" />);
    const link = screen.getByRole('link', { name: 'Télécharger le GPX · GR1' });
    expect(link.textContent?.trim()).toBe('GPX');
  });

  it('renders as a quiet text link, not a button, with variant="text"', () => {
    render(<GpxLink href="/api/trace/e1" compact variant="text" aria-label="Télécharger le GPX · GR1" />);
    const link = screen.getByRole('link', { name: 'Télécharger le GPX · GR1' });
    expect(link.textContent?.trim()).toBe('GPX');
    expect(link.className).not.toContain('border-ink');
    expect(link.className).toContain('min-h-11');
    expect(link.className).not.toContain('text-brand');
  });

  it('names a trace among several after its group or distance', () => {
    render(<GpxLink href="/api/trace/e1?t=1" title="110 km" />);
    const link = screen.getByRole('link', { name: 'Télécharger le GPX · 110 km' });
    expect(link).toHaveTextContent('Télécharger le GPX · 110 km');
  });
});
