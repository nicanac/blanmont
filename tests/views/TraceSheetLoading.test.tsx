/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// The real link reads the saved catalogue filters from sessionStorage: a plain one stands in.
vi.mock('@/app/features/traces/components/BackToCatalogue', async () => {
  const { default: Link } = await import('next/link');
  return { default: () => <Link href="/traces">Tous les parcours</Link> };
});

import TraceSheetLoading from '@/app/traces/[id]/loading';
import { FeedbackFormSkeleton, ReviewsSkeleton, TraceRidesSkeleton } from '@/app/traces/[id]/sheet-skeletons';

describe('Route sheet loading state (/traces/[id]/loading)', () => {
  it('prints the real cartouche frame: sheet name, legend terms and the back link', () => {
    render(<TraceSheetLoading />);
    expect(screen.getByText(/Feuille · Parcours & GPX/)).toBeInTheDocument();
    const legend = document.querySelector('[data-slot="sheet-legend"]') as HTMLElement;
    for (const term of ['Distance', 'Dénivelé', 'Direction', 'Départ']) {
      expect(within(legend).getByText(term)).toBeInTheDocument();
    }
    // The way back works while the trace loads.
    expect(screen.getByRole('link', { name: 'Tous les parcours' })).toHaveAttribute('href', '/traces');
  });

  it('prints the section titles of the sheet for real, in heading order', () => {
    render(<TraceSheetLoading />);
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual([
      'Temps estimés par groupe',
      'Au calendrier du club',
      'Avis du peloton',
      'Donner votre avis',
    ]);
  });

  it('reserves the map at its real height with the territory contour lines', () => {
    const { container } = render(<TraceSheetLoading />);
    const map = container.querySelector('.skeleton-map') as HTMLElement;
    expect(map).toBeTruthy();
    expect(map.className).toContain('h-[340px]');
    expect(map.className).toContain('sm:h-[420px]');
    expect(map.querySelector('.carte-relief')).toBeTruthy();
  });

  it('announces what is loading once per part and keeps every placeholder decorative', () => {
    const { container } = render(<TraceSheetLoading />);
    for (const label of [
      'Chargement du parcours…',
      'Chargement des sorties du calendrier…',
      'Chargement des avis du peloton…',
      'Chargement du formulaire d’avis…',
    ]) {
      expect(screen.getByText(label).className).toContain('sr-only');
    }
    const placeholders = container.querySelectorAll('.skeleton-line, .skeleton-block, .skeleton-map');
    expect(placeholders.length).toBeGreaterThan(15);
    placeholders.forEach((el) => expect(el.closest('[aria-hidden="true"]')).not.toBeNull());
  });
});

describe('Route sheet part skeletons', () => {
  it('rides: the real title without the id the streamed section owns', () => {
    const { container } = render(<TraceRidesSkeleton />);
    expect(screen.getByRole('heading', { name: 'Au calendrier du club' })).not.toHaveAttribute('id');
    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true');
  });

  it('reviews: two rows the shape of a review (avatar, name, stars, comment)', () => {
    const { container } = render(<ReviewsSkeleton />);
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelectorAll('li .rounded-full')).toHaveLength(2);
  });

  it('form: byline, comment and button placeholders in one busy region', () => {
    const { container } = render(<FeedbackFormSkeleton />);
    expect(container.querySelectorAll('[aria-busy="true"]')).toHaveLength(1);
    expect(container.querySelectorAll('.skeleton-block')).toHaveLength(2);
  });
});
