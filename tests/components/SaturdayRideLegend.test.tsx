/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}));
vi.mock('@/app/actions', () => ({ submitVoteAction: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/features/traces/components/TraceCard', () => ({ default: () => null }));
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));

import SaturdayRideView from '@/app/features/saturday-ride/components/SaturdayRideView';
import { GroupLabelsProvider } from '@/app/context/GroupLabelsContext';
import type { GroupSettings } from '@/app/constants/groups';

const SETTINGS: GroupSettings = {
  groups: [
    { code: 'A', label: 'GR1' },
    { code: 'B', label: 'GR2' },
    { code: 'BC', label: 'GR3' },
    { code: 'C', label: 'GR4' },
    { code: 'VTT', label: 'VTT' },
    { code: 'Gravel', label: 'Gravel' },
  ],
};

describe('/saturday-ride legend (#328)', () => {
  it('prints the configured group names, not a hard-coded A · B · C · VTT', () => {
    render(
      <GroupLabelsProvider initialSettings={SETTINGS}>
        <SaturdayRideView traces={[]} members={[]} activeRides={[]} votes={[]} />
      </GroupLabelsProvider>
    );
    expect(screen.getByText('GR1, GR2, GR3, GR4, VTT & Gravel')).toBeInTheDocument();
    expect(screen.queryByText('A · B · C · VTT')).toBeNull();
  });
});
