/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import SecuritePage from '@/app/securite/page';

// The islands read these browser APIs on mount; jsdom has neither.
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
  window.localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/securite composition (#349)', () => {
  it('prints each crash-protocol step once, as an item of a numbered list', () => {
    const { container } = render(<SecuritePage />);
    const section = container.querySelector('#chute') as HTMLElement;
    const list = section.querySelector('ol') as HTMLElement;
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    for (const title of ['Protéger', 'Ne pas retirer le casque', 'Appeler le 112', 'Prévenir le contact ICE']) {
      expect(within(list).getAllByText(title, { exact: true })).toHaveLength(1);
    }
  });

  it('lists the four relay beats and the signals as lists, not card grids', () => {
    const { container } = render(<SecuritePage />);
    expect(container.querySelector('#relais ol')?.children).toHaveLength(4);
    expect(container.querySelectorAll('#signaux ul > li').length).toBeGreaterThanOrEqual(8);
    expect(container.querySelectorAll('#signaux .shadow-xs, #relais .shadow-xs, #chute ol .shadow-xs, #depart .shadow-xs')).toHaveLength(0);
  });

  it('renders the three pre-ride checklists as groups of checkboxes', () => {
    render(<SecuritePage />);
    for (const title of ['Le vélo', 'La sacoche', 'Sur vous']) {
      expect(screen.getByRole('group', { name: title })).toBeInTheDocument();
    }
    expect(screen.getByRole('checkbox', { name: /Freins/ })).toBeInTheDocument();
  });

  it('filters the signals with the same round pills as /blog (#324)', () => {
    const { container } = render(<SecuritePage />);
    const pills = Array.from(container.querySelectorAll<HTMLButtonElement>('#signaux button[aria-pressed]'));
    for (const label of ['Tous8', 'Chaussée', 'Trafic', 'Peloton']) {
      const pill = pills.find((b) => b.textContent?.startsWith(label));
      expect(pill, label).toBeDefined();
      expect(pill!.className).toContain('rounded-full');
    }
    expect(pills.find((b) => b.textContent === 'Tous8')).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps 112 one tap away in the chapter bar, outlined so the crash chapter holds the only red fill (#326)', () => {
    render(<SecuritePage />);
    const nav = screen.getByRole('navigation', { name: /chapitres/i });
    const call = within(nav).getByRole('link', { name: 'Appeler le 112' });
    expect(call).toHaveAttribute('href', 'tel:112');
    expect(call.className.split(/\s+/)).not.toContain('bg-brand');
  });
});
