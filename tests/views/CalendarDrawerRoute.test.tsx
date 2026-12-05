// @vitest-environment jsdom
import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarEvent } from '@/app/types';

vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/app/components/ui/RideWeatherBadge', () => ({ default: () => null }));
// The photos section animates with gsap, which needs a real browser.
vi.mock('@/app/calendrier/EventPhotos', () => ({ default: () => null }));

let mockUser: { id: string; name: string } | null = null;
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, isAuthenticated: Boolean(mockUser), isAdmin: false }),
}));
vi.mock('@/app/actions', () => ({
  submitEventReviewAction: vi.fn(),
  deleteEventReviewAction: vi.fn(),
}));
vi.mock('@/app/actions/polls', () => ({ hasAnsweredPollForRideAction: vi.fn(() => Promise.resolve(false)) }));

import CalendarDrawer from '@/app/calendrier/CalendarDrawer';

// Two points around Blanmont (encoded polyline, precision 5): a one-way route.
const LINE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

const ride: CalendarEvent = {
  id: 'ride-1',
  isoDate: '2026-12-05',
  location: 'Blanmont',
  distances: '70-90',
  departure: '13h',
  address: '',
  remarks: '',
  alternative: '',
  group: 'Club',
  traceId: 't-perwez',
};
const route = { name: 'Boucle de Perwez', polyline: LINE };

describe('CalendarDrawer · route drawing', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T08:47:00'));
    mockUser = { id: 'm-julie', name: 'Julie Renard' };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('draws the catalogue route for a member and links to its sheet', () => {
    const { container } = render(<CalendarDrawer event={ride} open onClose={() => undefined} route={route} />);
    const link = screen.getByRole('link', { name: /Tracé de la sortie\s*Boucle de Perwez\s*Voir le parcours/ });
    expect(link).toHaveAttribute('href', '/traces/t-perwez');
    // The drawing is decorative: the route name is printed next to it.
    const svg = link.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('svg path').length).toBeGreaterThan(0);
  });

  it('shows no route to a guest (traces are for members, #252)', () => {
    mockUser = null;
    render(<CalendarDrawer event={ride} open onClose={() => undefined} route={route} />);
    expect(screen.queryByText('Tracé de la sortie')).toBeNull();
  });

  it('shows nothing when the ride has no catalogue route', () => {
    render(<CalendarDrawer event={ride} open onClose={() => undefined} />);
    expect(screen.queryByText('Tracé de la sortie')).toBeNull();
  });
});
