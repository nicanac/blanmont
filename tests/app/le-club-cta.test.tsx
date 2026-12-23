/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import LeClubPage from '@/app/le-club/page';

vi.mock('@/app/lib/firebase/group-settings', async () => {
  const { DEFAULT_GROUP_SETTINGS } = await import('@/app/constants/groups');
  return { getCachedGroupSettings: vi.fn(async () => DEFAULT_GROUP_SETTINGS) };
});

vi.mock('@/app/lib/firebase', () => ({
  getMembers: vi.fn(async () => [{ id: 'm1', name: 'Anne Exemple', role: ['Capitaine de Route'], preferredGroup: 'Gravel' }]),
}));

describe('/le-club captains', () => {
  it('names the captains found in the members’ records', async () => {
    render(await LeClubPage());
    expect(screen.getByText('Capitaine')).toBeInTheDocument();
    expect(screen.getByText('Anne')).toBeInTheDocument();
    cleanup();
  });
});

describe('/le-club CTA links', () => {
  afterEach(() => {
    cleanup();
  });

  it('links Contacter le club to /contact and includes Réserver une sortie d’essai alongside the bottom buttons', async () => {
    render(await LeClubPage());

    const contactLink = screen.getByRole('link', { name: /Contacter le club/i });
    expect(contactLink).toHaveAttribute('href', '/contact');
    expect(contactLink.getAttribute('href')).not.toMatch(/^mailto:/i);

    const trialLinks = screen.getAllByRole('link', { name: /Réserver une sortie d'essai/i });
    expect(trialLinks.length).toBe(2);
    for (const link of trialLinks) {
      expect(link).toHaveAttribute('href', '/rejoindre');
    }

    const calendarLink = screen.getByRole('link', { name: /Voir le calendrier/i });
    expect(calendarLink).toHaveAttribute('href', '/calendrier');
  });

  it('gives the text the wide column and stacks the actions in a bounded rail (#452)', async () => {
    render(await LeClubPage());

    const band = screen.getByTestId('club-cta');
    // No shrink-0 flex row: the buttons can no longer squeeze the text column.
    expect(band.className).toContain('lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]');
    expect(band.className).not.toContain('lg:flex-row');

    const actions = screen.getByTestId('club-cta-actions');
    expect(actions.className).toContain('lg:grid-cols-1');
    expect(actions.className).not.toContain('shrink-0');
    expect(actions.querySelectorAll('a')).toHaveLength(3);
  });
});
