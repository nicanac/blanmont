/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { RideReviewTrace } from '@/app/lib/ride-review';

const traces = vi.hoisted(() => ({ value: [] as RideReviewTrace[] }));
vi.mock('@/app/actions/ride-review', () => ({
  getRideTraceReviewsAction: vi.fn(async () => traces.value),
}));
vi.mock('@/app/actions/traces', () => ({ submitTraceReview: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import RideTraceReviews from '@/app/calendrier/RideTraceReviews';

const event = { id: 'evt-0512', isoDate: '2026-12-05', location: 'Blanmont' };

describe('Calendar drawer: route-sheet reviews of a past ride', () => {
  beforeEach(() => {
    traces.value = [
      {
        traceId: 'trace_01',
        name: 'Boucle de la Hesbaye',
        label: 'GR1',
        distanceKm: 96,
        existing: null,
      },
      {
        traceId: 'trace_02',
        name: 'Les Trois Vallées',
        label: 'GR3',
        existing: {
          id: 'fb_9',
          traceId: 'trace_02',
          memberId: 'm-julie',
          rating: 4,
          comment: 'Belles côtes.',
        },
      },
    ];
  });

  it('shows one review form per trace, the member’s own review prefilled', async () => {
    render(
      <RideTraceReviews
        event={event}
        memberId="m-julie"
        memberName="Julie Renard"
        isAdmin={false}
      />
    );
    expect(
      await screen.findByRole('heading', { name: 'Boucle de la Hesbaye' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Les Trois Vallées' })).toBeInTheDocument();
    expect(screen.getAllByRole('radiogroup', { name: 'Votre note' })).toHaveLength(2);
    expect(screen.getByDisplayValue('Belles côtes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mettre à jour mon avis' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /fiche du parcours/i })[0]).toHaveAttribute(
      'href',
      '/traces/trace_01'
    );
    // Plain members never see the admin share text.
    expect(screen.queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument();
  });

  it('gives admins the WhatsApp text that asks the riders for their review', async () => {
    render(<RideTraceReviews event={event} memberId="m-admin" isAdmin />);
    const share = await screen.findByRole('link', { name: /partager sur whatsapp/i });
    const text = decodeURIComponent(share.getAttribute('href')!.split('text=')[1]);
    expect(share.getAttribute('href')).toMatch(/^https:\/\/api\.whatsapp\.com\/send\?text=/);
    expect(text).toContain('*Sortie du samedi 5 décembre*');
    expect(text).toContain('https://blanmont.vercel.app/traces/trace_01#feedback-form');
    expect(text).toContain('GR3 · Les Trois Vallées');
  });

  it('says so when the ride has no catalog trace', async () => {
    traces.value = [];
    render(<RideTraceReviews event={event} memberId="m-julie" isAdmin />);
    expect(await screen.findByText(/pas de parcours à noter/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument();
  });
});
