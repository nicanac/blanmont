/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Feedback } from '@/app/types';

const auth = vi.hoisted(() => ({
  value: { user: null as null | { id: string; name: string }, isAuthenticated: false, isAdmin: false, isLoading: false },
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth.value }));
vi.mock('@/app/actions/traces', () => ({
  uploadMapPreview: vi.fn(),
  generateMapPreview: vi.fn(),
  submitTraceReview: vi.fn(),
}));
vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _f, unoptimized: _u, priority: _p, ...props }: any) => <img src={src} alt={alt} {...props} />,
}));

import FeedbackList from '@/app/traces/[id]/FeedbackList';
import FeedbackForm from '@/app/traces/[id]/FeedbackForm';
import AdminTraceTools from '@/app/traces/[id]/AdminTraceTools';
import TraceActions, { gpxFileName } from '@/app/features/traces/components/TraceActions';

const reviews: Feedback[] = [
  { id: 'fb_1', traceId: 'trace_01', memberId: 'm-julie', rating: 5, comment: 'Superbe parcours.', createdAt: '2026-11-08T15:00:00.000Z' },
  { id: 'fb_2', traceId: 'trace_01', memberId: 'm-marc', rating: 3, comment: 'Travaux à Ottignies.' },
];
const authors = { 'm-julie': { name: 'Julie Renard' }, 'm-marc': { name: 'Marc Lambert' } };

function signIn(user: { id: string; name: string } | null, isAdmin = false): void {
  auth.value = { user, isAuthenticated: Boolean(user), isAdmin, isLoading: false };
}

describe('Route sheet: reviews (#309)', () => {
  beforeEach(() => signIn(null));

  it('shows no edit control to a visitor', () => {
    render(<FeedbackList feedbackList={reviews} authors={authors} />);
    expect(screen.getByText('Julie Renard')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '5 sur 5' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Modifier mon avis' })).not.toBeInTheDocument();
  });

  it("puts the edit control on the member's own review only", () => {
    signIn({ id: 'm-marc', name: 'Marc Lambert' });
    render(<FeedbackList feedbackList={reviews} authors={authors} />);
    const edits = screen.getAllByRole('button', { name: 'Modifier mon avis' });
    expect(edits).toHaveLength(1);
    expect(edits[0].closest('li')).toHaveTextContent('Marc Lambert');
    expect(screen.getByText('(vous)')).toBeInTheDocument();
  });

  it('invites a visitor to sign in and come back to the route', () => {
    render(<FeedbackForm traceId="trace_01" feedbackList={reviews} />);
    expect(screen.getByRole('link', { name: /se connecter/i })).toHaveAttribute('href', '/login?redirect=%2Ftraces%2Ftrace_01');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it("starts a member's form from their existing review", () => {
    signIn({ id: 'm-julie', name: 'Julie Renard' });
    render(<FeedbackForm traceId="trace_01" feedbackList={reviews} />);
    expect(screen.getByRole('textbox', { name: 'Votre avis' })).toHaveValue('Superbe parcours.');
    expect(screen.getByRole('radio', { name: '5 étoiles' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Mettre à jour mon avis' })).toBeEnabled();
    // The author comes from the session on the server: the form sends no member id.
    expect(document.querySelector('input[name="memberId"]')).toBeNull();
  });
});

describe('Route sheet: admin tools (#309)', () => {
  it('renders nothing for a visitor or a plain member', () => {
    signIn(null);
    const { container, rerender } = render(<AdminTraceTools traceId="trace_01" canGenerateFromKomoot />);
    expect(container).toBeEmptyDOMElement();
    signIn({ id: 'm-julie', name: 'Julie' });
    rerender(<AdminTraceTools traceId="trace_01" canGenerateFromKomoot />);
    expect(container).toBeEmptyDOMElement();
  });

  it('gives an admin the edit link and the picture tools', () => {
    signIn({ id: 'm-nicolas', name: 'Nicolas' }, true);
    render(<AdminTraceTools traceId="trace_01" canGenerateFromKomoot={false} />);
    expect(screen.getByRole('link', { name: /modifier le parcours/i })).toHaveAttribute('href', '/traces/trace_01/edit');
    expect(screen.getByLabelText('Image de la carte (URL)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /komoot/i })).not.toBeInTheDocument();
  });
});

describe('Route sheet: actions (#315)', () => {
  it('falls back to the stored GPX file when there is no track', () => {
    render(<TraceActions name="Boucle" gpxUrl="https://example.org/a.gpx" mapUrl="https://www.komoot.com/tour/1" />);
    expect(screen.getByRole('link', { name: /télécharger le gpx/i })).toHaveAttribute('href', 'https://example.org/a.gpx');
    expect(screen.getByRole('link', { name: /voir sur komoot/i })).toHaveAttribute('href', 'https://www.komoot.com/tour/1');
  });

  it('builds the GPX from the track when there is one', () => {
    render(<TraceActions name="Boucle" polyline="_p~iF~ps|U_ulLnnqC" mapUrl="https://www.strava.com/routes/9" />);
    expect(screen.getByRole('button', { name: /télécharger le gpx/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voir sur strava/i })).toBeInTheDocument();
  });

  it('makes the map the primary action when there is no GPX, and renders nothing without links', () => {
    const { container, rerender } = render(<TraceActions name="Boucle" mapUrl="https://connect.garmin.com/modern/course/1" />);
    expect(screen.getByRole('link', { name: /voir sur garmin connect/i })).toHaveClass('bg-brand');
    rerender(<TraceActions name="Boucle" mapUrl="javascript:alert(1)" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('names the GPX file after the route', () => {
    expect(gpxFileName('Boucle de l’Orne et de la Thyle')).toBe('boucle_de_l_orne_et_de_la_thyle.gpx');
    expect(gpxFileName('—')).toBe('parcours.gpx');
  });
});
