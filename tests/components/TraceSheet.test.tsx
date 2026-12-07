/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Feedback } from '@/app/types';

const auth = vi.hoisted(() => ({
  value: {
    user: null as null | { id: string; name: string; avatarUrl?: string },
    isAuthenticated: false,
    isAdmin: false,
    isLoading: false,
  },
}));
const adminAccess = vi.hoisted(() => ({
  value: null as null | { isAdmin: boolean; isOwner: boolean; sections: string[] },
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth.value }));
vi.mock('@/app/admin/components/useMyAdminAccess', () => ({
  useMyAdminAccess: () => adminAccess.value,
}));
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
import ElevationProfile from '@/app/features/traces/components/ElevationProfile';
import TraceInteractiveRoute from '@/app/features/traces/components/TraceInteractiveRoute';

const reviews: Feedback[] = [
  { id: 'fb_1', traceId: 'trace_01', memberId: 'm-julie', rating: 5, comment: 'Superbe parcours.', createdAt: '2026-11-08T15:00:00.000Z' },
  { id: 'fb_2', traceId: 'trace_01', memberId: 'm-marc', rating: 3, comment: 'Travaux à Ottignies.' },
];
const authors = { 'm-julie': { name: 'Julie Renard' }, 'm-marc': { name: 'Marc Lambert' } };

function signIn(user: { id: string; name: string; avatarUrl?: string } | null, isAdmin = false): void {
  auth.value = { user, isAuthenticated: Boolean(user), isAdmin, isLoading: false };
  adminAccess.value = null;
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
    // Peek Rating stars: a radiogroup named by the visible "Votre note" label.
    expect(screen.getByRole('radiogroup', { name: 'Votre note' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '5 sur 5, À refaire' })).toHaveAttribute('aria-checked', 'true');
    expect(document.querySelector('input[name="rating"]')).toHaveValue('5');
    expect(screen.getByRole('button', { name: 'Mettre à jour mon avis' })).toBeEnabled();
    // The author comes from the session on the server: the form sends no member id.
    expect(document.querySelector('input[name="memberId"]')).toBeNull();
  });

  it('renders MemberAvatar frames, ignores default-avatar placeholders, and prefers the signed-in user live photo (#528)', () => {
    signIn({
      id: 'm-julie',
      name: 'Julie Renard',
      avatarUrl: 'https://res.cloudinary.com/club/image/upload/v2/julie-new.jpg',
    });
    render(
      <FeedbackList
        feedbackList={reviews}
        authors={{
          'm-julie': { name: 'Julie Renard', photoUrl: 'https://res.cloudinary.com/club/image/upload/v1/julie-old.jpg' },
          'm-marc': { name: 'Marc Lambert', photoUrl: '/images/default-avatar.svg' },
        }}
      />
    );

    const juliePhoto = screen.getByRole('img', { name: 'Julie Renard' });
    expect(juliePhoto).toHaveAttribute('src', expect.stringContaining('julie-new.jpg'));
    expect(juliePhoto.parentElement).toHaveClass('rounded-md');
    expect(juliePhoto.parentElement).not.toHaveClass('rounded-full');

    // Placeholder / default-avatar URLs fall back to initials inside MemberAvatar instead of rendering a broken image.
    expect(screen.queryByRole('img', { name: 'Marc Lambert' })).not.toBeInTheDocument();
    expect(screen.getByText('ML')).toBeInTheDocument();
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

  it('gives an admin or delegated traces officer the edit link and the picture tools', () => {
    signIn({ id: 'm-nicolas', name: 'Nicolas' }, true);
    render(<AdminTraceTools traceId="trace_01" canGenerateFromKomoot={false} />);
    expect(screen.getByRole('link', { name: /modifier le parcours/i })).toHaveAttribute('href', '/admin/traces/trace_01/edit');
    expect(screen.getByLabelText('Image de la carte (URL)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /komoot/i })).not.toBeInTheDocument();

    signIn({ id: 'm-cap', name: 'Capitaine' }, false);
    adminAccess.value = { isAdmin: false, isOwner: false, sections: ['traces'] };
    render(<AdminTraceTools traceId="trace_01" canGenerateFromKomoot />);
    expect(screen.getAllByRole('link', { name: /modifier le parcours/i })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Reprendre l’image Komoot' })).toBeInTheDocument();
  });

  it('offers map preview generation for non-Komoot routes that have a polyline', () => {
    signIn({ id: 'm-nicolas', name: 'Nicolas' }, true);
    render(<AdminTraceTools traceId="trace_02" canGenerateFromKomoot={false} hasPolyline />);
    expect(screen.getByRole('button', { name: 'Générer l’aperçu carte' })).toBeInTheDocument();
  });
});

describe('Route sheet: actions (#315)', () => {
  it('links GPX downloads to /api/traces/[id]/gpx and shows the map & share trigger', () => {
    render(
      <TraceActions
        traceId="trace_01"
        name="Boucle"
        hasGpx
        mapUrl="https://www.komoot.com/tour/1"
      />
    );
    expect(screen.getByRole('link', { name: /télécharger le gpx/i })).toHaveAttribute(
      'href',
      '/api/traces/trace_01/gpx'
    );
    expect(screen.getByRole('link', { name: /voir sur komoot/i })).toHaveAttribute(
      'href',
      'https://www.komoot.com/tour/1'
    );
    expect(screen.getByRole('button', { name: /partager/i })).toBeInTheDocument();
  });

  it('makes the map the primary action when there is no GPX, and omits both when unsafe', () => {
    const { rerender } = render(
      <TraceActions
        traceId="trace_02"
        name="Boucle"
        hasGpx={false}
        mapUrl="https://connect.garmin.com/modern/course/1"
      />
    );
    expect(screen.getByRole('link', { name: /voir sur garmin connect/i })).toHaveClass('bg-brand');
    expect(screen.queryByRole('link', { name: /télécharger le gpx/i })).not.toBeInTheDocument();

    rerender(<TraceActions traceId="trace_02" name="Boucle" hasGpx={false} mapUrl="javascript:alert(1)" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /partager/i })).toBeInTheDocument();
  });

  it('names the GPX file after the route', () => {
    expect(gpxFileName('Boucle de l’Orne et de la Thyle')).toBe('boucle_de_l_orne_et_de_la_thyle.gpx');
    expect(gpxFileName('—')).toBe('parcours.gpx');
  });
});

describe('Route sheet: ElevationProfile', () => {
  it('renders an SVG elevation chart, sr-only summary table, and responds to keyboard scrub', () => {
    const onHover = vi.fn();
    render(
      <ElevationProfile
        points={[
          [0, 110],
          [10, 160],
          [20, 210],
          [30, 140],
        ]}
        totalDistanceKm={30}
        onHoverIndex={onHover}
      />
    );

    expect(screen.getByRole('img', { name: /profil altimétrique entre 110 et 210 mètres/i })).toBeInTheDocument();
    expect(screen.getByText('Mi-parcours')).toBeInTheDocument();

    const scrubber = screen.getByRole('region', { name: /profil altimétrique/i });
    fireEvent.keyDown(scrubber, { key: 'ArrowRight' });
    expect(onHover).toHaveBeenCalledWith(1);
    expect(screen.getByText(/10 km/i)).toBeInTheDocument();
  });
});

describe('Route sheet: TraceInteractiveRoute uniform fallback', () => {
  it('always renders a uniform IGN topographic card even when polyline, photo and elevationProfile are missing', () => {
    render(
      <TraceInteractiveRoute
        name="Vers Zolder #150"
        distanceKm={150}
        directionLabel="Nord-Est"
        endpoints="Boucle au départ de Blanmont"
      />
    );

    expect(screen.getByText(/carte topographique indisponible/i)).toBeInTheDocument();
    expect(screen.getByText('Vers Zolder #150')).toBeInTheDocument();
    expect(screen.getByText(/150 km · Nord-Est · Boucle au départ de Blanmont/i)).toBeInTheDocument();
    // The online map link lives in the cartouche (TraceActions) only, never twice (#315).
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});