/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import CustomizeDashboardLink from '@/app/components/app-dashboard/CustomizeDashboardLink';

const display = vi.hoisted(() => ({ standalone: true }));

vi.mock('@/app/hooks/useIsStandalone', () => ({ useIsStandalone: () => display.standalone }));

describe('CustomizeDashboardLink (header entry next to the theme switch)', () => {
  beforeEach(() => {
    display.standalone = true;
  });

  it('leads a member to the dashboard settings', () => {
    render(<CustomizeDashboardLink isAuthenticated />);
    expect(screen.getByRole('link', { name: 'Personnaliser mon tableau' })).toHaveAttribute(
      'href',
      '/profile#mon-tableau'
    );
  });

  it('sends a guest through the login, back to the same settings', () => {
    render(<CustomizeDashboardLink isAuthenticated={false} />);
    expect(screen.getByRole('link', { name: 'Personnaliser mon tableau' })).toHaveAttribute(
      'href',
      `/login?redirect=${encodeURIComponent('/profile#mon-tableau')}`
    );
  });

  it('is hidden in a browser tab, where « Mon tableau » does not exist', () => {
    display.standalone = false;
    render(<CustomizeDashboardLink isAuthenticated />);
    expect(screen.queryByRole('link', { name: 'Personnaliser mon tableau' })).toBeNull();
  });
});
