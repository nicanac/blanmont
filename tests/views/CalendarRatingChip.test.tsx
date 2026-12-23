/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarEvent, EventReview } from '@/app/types';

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
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/components/ui/RideWeatherBadge', () => ({ default: () => null }));
// The photos section animates with gsap, which needs a real browser.
vi.mock('@/app/calendrier/EventPhotos', () => ({ default: () => null }));
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false, isAdmin: false }),
}));
vi.mock('@/app/actions', () => ({ submitEventReviewAction: vi.fn(), deleteEventReviewAction: vi.fn() }));
vi.mock('@/app/actions/polls', () => ({ hasAnsweredPollForRideAction: vi.fn() }));

import CalendarView from '@/app/calendrier/CalendarView';

const ride: CalendarEvent = {
  id: 'ride-1',
  isoDate: '2026-12-05',
  location: 'Blanmont',
  distances: '75-95',
  departure: '13h',
  address: '',
  remarks: '',
  alternative: '',
  group: 'Club',
};

const review = (memberId: string, rating: number): EventReview => ({
  createdAt: '2026-09-22T12:00:00Z',
  id: memberId,
  eventId: ride.id,
  memberId,
  memberName: memberId,
  rating,
  comment: 'Belle sortie.',
});

describe('Calendar agenda: rating chip and distances (#320)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T08:47:00'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('prints the average rating with a decimal comma', () => {
    render(<CalendarView events={[ride]} initialReviewsMap={{ [ride.id]: [review('a', 4), review('b', 5)] }} />);
    expect(screen.getByText('4,5/5')).toBeInTheDocument();
    expect(screen.queryByText(/4\.5/)).toBeNull();
  });

  it('prints the announced distances as an en-dash range with the unit', () => {
    render(<CalendarView events={[ride]} />);
    expect(screen.getAllByText('75–95 km').length).toBeGreaterThan(0);
    expect(screen.queryByText(/75-95/)).toBeNull();
  });
});
