/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  loadHomeRideReview: vi.fn(),
  getCalendarEvents: vi.fn(),
  getAllAttendance: vi.fn(),
}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/app/components/brevet/BrevetInvite', () => ({ BrevetInvite: () => null }));
vi.mock('@/app/lib/pwa/config', () => ({ isPwaEnabled: () => true }));
vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: m.getSessionUser }));
vi.mock('@/app/lib/firebase/members', () => ({ getMemberAppDashboard: async () => [] }));
vi.mock('@/app/lib/home-sections', () => ({ loadAppDashboardSections: async () => ({}) }));
vi.mock('@/app/lib/firebase', () => ({
  getCalendarEvents: m.getCalendarEvents,
  getAllAttendance: m.getAllAttendance,
}));
vi.mock('@/app/lib/home-ride-review', () => ({ loadHomeRideReview: m.loadHomeRideReview }));
vi.mock('@/app/components/app-dashboard/AppOnlyGuard', () => ({ default: () => null }));
vi.mock('@/app/components/home/RideReviewStrip', () => ({
  default: () => <p>Qui a été le coureur du jour ?</p>,
}));

import MonTableauPage from '@/app/mon-tableau/page';

describe('/mon-tableau post-ride card', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.getCalendarEvents.mockResolvedValue([]);
    m.getAllAttendance.mockResolvedValue([]);
    m.loadHomeRideReview.mockResolvedValue({
      pending: [{ eventId: 'e-sat', isoDate: '2026-12-12', location: 'B', traces: [] }],
      feedback: null,
    });
  });

  it('puts the vote of the home cover above the blocks for a member who rode', async () => {
    m.getSessionUser.mockResolvedValue({ id: 'm-ana', name: 'Ana' });
    render(await MonTableauPage());
    expect(screen.getByText('Qui a été le coureur du jour ?')).toBeInTheDocument();
    expect(m.loadHomeRideReview).toHaveBeenCalledWith('m-ana', [], [], expect.any(String));
  });

  it('shows no card to a guest, reading nothing', async () => {
    m.getSessionUser.mockResolvedValue(null);
    render(await MonTableauPage());
    expect(screen.queryByText('Qui a été le coureur du jour ?')).toBeNull();
    expect(m.loadHomeRideReview).not.toHaveBeenCalled();
  });
});
