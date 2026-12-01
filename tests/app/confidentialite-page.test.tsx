/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ConfidentialitePage from '@/app/confidentialite/page';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/app/components/consent/OpenCookiePreferencesButton', () => ({
  default: () => <button type="button">Préférences cookies</button>,
}));

describe('/confidentialite cartouche title', () => {
  it('uses the sentence-case title and a French, hyphenating h1', () => {
    render(<ConfidentialitePage />);

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('Politique de confidentialité');
    expect(h1.getAttribute('lang')).toBe('fr');
    expect(h1.className).toContain('hyphens-auto');
  });

  it('prints the cookie categories as non-wrapping Badges (#324)', () => {
    render(<ConfidentialitePage />);
    const essential = screen.getAllByText('Essentiel');
    expect(essential).toHaveLength(2);
    for (const chip of essential) {
      expect(chip.parentElement!.className).toContain('whitespace-nowrap');
      expect(chip.parentElement!.className).toContain('text-vert-strong');
    }
    const analytics = screen.getByText('Analytique (optionnel)').parentElement as HTMLElement;
    expect(analytics.className).toContain('whitespace-nowrap');
    // Amber is never text on paper: the warning Badge uses ambre-ink.
    expect(analytics.className).toContain('text-ambre-ink');
    expect(analytics.className).not.toMatch(/(^|\s)text-ambre(\s|$)/);
  });
});
