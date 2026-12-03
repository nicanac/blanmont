/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Navbar from '@/app/components/layout/Navbar';

vi.mock('next/navigation', () => ({ usePathname: () => '/profile' }));
vi.mock('@/app/components/layout/ThemeToggle', () => ({ default: () => null }));
vi.mock('@/app/admin/acces/actions', () => ({ getMyAdminAccessAction: vi.fn() }));
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Jean Membre', role: ['Admin'] },
    logout: vi.fn(),
    isAuthenticated: true,
    isAdmin: true,
  }),
}));

/**
 * The root layout puts <Navbar /> and <main> side by side in <body>. Headless UI's own outside-click
 * check counts every other <body> child as part of a popover nested in the navbar's Popover, so a
 * press on the page content must still close the desktop menus (#446).
 */
function renderLikeLayout(): HTMLElement {
  const main = document.createElement('main');
  main.textContent = 'Contenu de la page';
  render(<Navbar />);
  document.body.appendChild(main);
  return main;
}

/** A real press: Headless UI listens to pointerdown + pointerup, browsers then fire click. */
function pressOn(el: Element): void {
  fireEvent.pointerDown(el);
  fireEvent.mouseDown(el);
  fireEvent.pointerUp(el);
  fireEvent.mouseUp(el);
  fireEvent.click(el);
}

function desktopButton(label: string): HTMLButtonElement {
  const button = screen.getAllByText(label)[0].closest('button');
  if (!button) throw new Error(`${label} button not found`);
  return button as HTMLButtonElement;
}

describe('Navbar desktop menus close on an outside press (#446)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('closes « Mon compte » when the page content is pressed', async () => {
    const main = renderLikeLayout();
    fireEvent.click(desktopButton('Mon compte'));
    expect(await screen.findByText('Connecté en tant que')).toBeInTheDocument();

    pressOn(main);
    await waitFor(() => expect(screen.queryByText('Connecté en tant que')).toBeNull());
  });

  it('closes « Le club » when the page content is pressed', async () => {
    const main = renderLikeLayout();
    const club = desktopButton('Le Club');
    fireEvent.click(club);
    await waitFor(() => expect(club).toHaveAttribute('aria-expanded', 'true'));

    pressOn(main);
    await waitFor(() => expect(club).toHaveAttribute('aria-expanded', 'false'));
  });

  it('keeps a menu open when its own panel is pressed', async () => {
    renderLikeLayout();
    fireEvent.click(desktopButton('Mon compte'));
    const heading = await screen.findByText('Connecté en tant que');

    pressOn(heading);
    expect(screen.getByText('Connecté en tant que')).toBeInTheDocument();
  });
});
