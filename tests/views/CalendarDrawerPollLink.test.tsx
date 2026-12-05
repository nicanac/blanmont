/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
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
const hasAnsweredPollForRideAction = vi.fn();
vi.mock('@/app/actions/polls', () => ({
  hasAnsweredPollForRideAction: (...args: unknown[]) => hasAnsweredPollForRideAction(...args),
}));

import CalendarDrawer from '@/app/calendrier/CalendarDrawer';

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
};

const renderDrawer = (event: CalendarEvent = ride) =>
  render(<CalendarDrawer event={event} open onClose={() => undefined} />);

describe('CalendarDrawer · poll link of an upcoming ride', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The ride is upcoming whatever day the suite runs.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T08:47:00'));
    mockUser = { id: 'm-julie', name: 'Julie Renard' };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('offers "Gérer ma présence" while the member has not voted', async () => {
    hasAnsweredPollForRideAction.mockResolvedValue(false);
    renderDrawer();
    await waitFor(() => expect(hasAnsweredPollForRideAction).toHaveBeenCalledWith('2026-12-05'));
    expect(screen.getByRole('link', { name: 'Gérer ma présence' })).toHaveAttribute('href', '/sondage');
    expect(screen.queryByText("J'ai déjà voté")).toBeNull();
  });

  it('says "J\'ai déjà voté" once the poll of the weekend is filled in', async () => {
    hasAnsweredPollForRideAction.mockResolvedValue(true);
    renderDrawer();
    const link = await screen.findByRole('link', { name: "J'ai déjà voté" });
    expect(link).toHaveAttribute('href', '/sondage'); // the answer stays editable
    expect(screen.queryByText('Gérer ma présence')).toBeNull();
  });

  it('keeps "Gérer ma présence" and reads nothing for a visitor', () => {
    mockUser = null;
    renderDrawer();
    expect(hasAnsweredPollForRideAction).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Gérer ma présence' })).toBeInTheDocument();
  });

  it('keeps "Gérer ma présence" when the check fails', async () => {
    hasAnsweredPollForRideAction.mockRejectedValue(new Error('offline'));
    renderDrawer();
    await waitFor(() => expect(hasAnsweredPollForRideAction).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'Gérer ma présence' })).toBeInTheDocument();
  });

  it('shows "Consulter le sondage" for a past ride, whatever the vote', async () => {
    hasAnsweredPollForRideAction.mockResolvedValue(true);
    renderDrawer({ ...ride, isoDate: '2026-11-21' });
    await waitFor(() => expect(hasAnsweredPollForRideAction).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'Consulter le sondage' })).toBeInTheDocument();
  });
});
