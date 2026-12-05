/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
vi.mock('@/app/components/outfit/RideOutfitGuide', () => ({ default: () => null }));
vi.mock('@/app/calendrier/EventPhotos', () => ({ default: () => null }));

let mockAdmin = false;
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'm-1', name: 'Julie Renard' }, isAuthenticated: true, isAdmin: mockAdmin }),
}));
vi.mock('@/app/actions', () => ({ submitEventReviewAction: vi.fn(), deleteEventReviewAction: vi.fn() }));
vi.mock('@/app/actions/polls', () => ({ hasAnsweredPollForRideAction: vi.fn().mockResolvedValue(false) }));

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
  group: 'Blanmont',
};

const renderDrawer = () => render(<CalendarDrawer event={ride} open onClose={() => undefined} />);

describe('CalendarDrawer · phone layout', () => {
  beforeEach(() => {
    mockAdmin = false;
  });

  it('scrolls the cover, the figures, the tabs and the content as one sheet, tabs pinned', () => {
    const { container } = renderDrawer();
    const scroller = container.querySelector('[data-drawer-scroll]');
    expect(scroller).not.toBeNull();
    expect(scroller).toHaveClass('overflow-y-auto');
    // Cover, figures and tabs live inside the scroller, so they scroll away on a phone.
    expect(within(scroller as HTMLElement).getByRole('heading', { name: 'Blanmont' })).toBeInTheDocument();
    const tabs = within(scroller as HTMLElement).getByRole('button', { name: /Parcours/ }).parentElement;
    expect(tabs).toHaveClass('sticky', 'top-0');
  });

  it('shows the four figures on one row, as terms and values', () => {
    const { container } = renderDrawer();
    const strip = container.querySelector('dl');
    expect(strip).toHaveClass('grid-cols-4');
    expect(strip?.querySelectorAll('dt')).toHaveLength(4);
    expect(within(strip as HTMLElement).getByText('70–90 km')).toBeInTheDocument();
  });

  it('keeps the footer off phones: the X closes, and admins edit from the header', () => {
    mockAdmin = true;
    renderDrawer();
    const footerClose = screen.getByRole('button', { name: 'Fermer' });
    expect(footerClose.parentElement).toHaveClass('hidden', 'sm:flex');
    const headerEdit = screen.getByRole('link', { name: "Modifier la sortie dans l'admin" });
    expect(headerEdit).toHaveAttribute('href', '/admin/events/ride-1/edit');
    expect(headerEdit).toHaveClass('sm:hidden');
  });

  it('starts the other tab at its top when the sheet was scrolled past the cover', () => {
    const { container } = renderDrawer();
    const scroller = container.querySelector('[data-drawer-scroll]') as HTMLElement;
    const tabs = screen.getByRole('button', { name: /Parcours/ }).parentElement as HTMLElement;
    Object.defineProperty(tabs, 'offsetTop', { configurable: true, value: 180 });
    scroller.scrollTop = 900;
    fireEvent.click(screen.getByRole('button', { name: /Débriefs/ }));
    expect(scroller.scrollTop).toBe(180);
  });
});
