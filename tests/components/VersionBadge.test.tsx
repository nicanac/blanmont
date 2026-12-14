/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import VersionBadge from '@/app/components/layout/VersionBadge';

describe('VersionBadge (app/components/layout/VersionBadge.tsx)', () => {
  it('prints the live version and opens the changelog page', () => {
    render(<VersionBadge version="0.52.0" date="2026-11-28" />);

    const link = screen.getByRole('link', {
      name: 'v0.52.0, version du site, mise en ligne le 28 novembre 2026. Voir les nouveautés',
    });
    expect(link).toHaveAttribute('href', '/nouveautes');
    expect(within(link).getByText('v0.52.0')).toBeInTheDocument();
    // Lower-case "v" even though Badge letters are upper-case.
    expect(link.querySelector('.normal-case')).not.toBeNull();
  });

  it('still works without a release date', () => {
    render(<VersionBadge version="1.0.0" date={null} />);
    expect(
      screen.getByRole('link', { name: 'v1.0.0, version du site. Voir les nouveautés' })
    ).toHaveAttribute('title', 'Version 1.0.0');
  });
});

// Footer.tsx is an async server component: keep its data and map modules out of this test.
vi.mock('@/app/lib/firebase/calendar', () => ({
  getCalendarEvents: vi.fn(async () => []),
  getNextScheduledRide: vi.fn(() => null),
}));
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));
vi.mock('@/app/components/layout/NextRideCard', () => ({ default: () => null }));
vi.mock('@/app/components/layout/ThemeToggle', () => ({ default: () => null }));
// The footer's sign-in entry reads the session (#301): no provider in this test.
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: null, isLoading: false }) }));
vi.mock('@/app/components/consent/OpenCookiePreferencesButton', () => ({
  default: ({ children }: { children?: React.ReactNode }) => <button type="button">{children}</button>,
}));

describe('Footer imprint', () => {
  it('carries the version badge of the deployed changelog next to the legal links', async () => {
    const { default: Footer } = await import('@/app/components/layout/Footer');
    const { getCurrentVersion } = await import('@/app/lib/changelog-source');
    const { version } = getCurrentVersion();

    render(await Footer());

    const badge = screen.getByRole('link', { name: new RegExp(`^v${version.replace(/\./g, '\\.')}, version du site`) });
    expect(badge).toHaveAttribute('href', '/nouveautes');
    // Same row as "Confidentialité" and the cookie settings.
    const row = screen.getByRole('link', { name: 'Confidentialité' }).parentElement!;
    expect(row).toContainElement(badge);
    expect(within(row).getByRole('button', { name: 'Gestion des cookies' })).toBeInTheDocument();
  });
});
