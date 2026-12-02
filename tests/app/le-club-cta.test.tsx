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
});
