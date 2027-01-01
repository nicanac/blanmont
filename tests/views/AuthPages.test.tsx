/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

let query = '';
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(query),
}));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

let auth: Record<string, unknown>;
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../app/actions', () => ({
  requestAccountActivationAction: vi.fn(),
  submitVoteAction: vi.fn(),
}));
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));
vi.mock('../../app/components/carte/TerritoryMap', () => ({ default: () => null }));
vi.mock('../../app/lib/firebase/client', () => ({
  getFirebaseAuth: vi.fn(),
  verifyPasswordResetCode: vi.fn(),
  confirmPasswordReset: vi.fn(),
  applyActionCode: vi.fn(),
}));
vi.mock('../../app/features/traces/components/TraceCard', () => ({ default: () => null }));

import LoginPage from '@/app/login/page';
import AuthActionPage from '@/app/auth/action/page';
import SaturdayRideView from '@/app/features/saturday-ride/components/SaturdayRideView';
import { loginContextLine } from '@/app/lib/auth/login-context';

beforeEach(() => {
  query = '';
  auth = { isAuthenticated: false, isLoading: false, loginWithReason: vi.fn(), login: vi.fn() };
});

describe('login context line (#331)', () => {
  it('says why the visitor is asked to sign in', () => {
    expect(loginContextLine('/checkout?campaign=c1')).toBe('Connectez-vous pour finaliser votre commande.');
    expect(loginContextLine('/saturday-ride')).toBe('Connectez-vous pour voter le parcours de samedi.');
    expect(loginContextLine('/profile/pass')).toBe('Connectez-vous pour afficher votre pass membre.');
    expect(loginContextLine('/some/other-page')).toBe('Connectez-vous : vous reviendrez ensuite sur cette page.');
  });

  it('has no sentence without a safe redirect', () => {
    expect(loginContextLine(null)).toBeNull();
    expect(loginContextLine('/')).toBeNull();
    expect(loginContextLine('https://evil.example')).toBeNull();
    expect(loginContextLine('//evil.example')).toBeNull();
  });

  it('prints the sentence in the login card', () => {
    query = 'redirect=%2Fcheckout';
    render(<LoginPage />);
    expect(screen.getByTestId('login-context')).toHaveTextContent('finaliser votre commande');
  });
});

describe('auth pages share one card, one field and 44 px targets (#325, #329, #330)', () => {
  it('prints login fields with the shared field style, 16 px text on phones', () => {
    const { container } = render(<LoginPage />);
    const email = screen.getByLabelText('Adresse e-mail');
    const password = screen.getByLabelText('Mot de passe');
    for (const field of [email, password]) {
      expect(field.className).toMatch(/\btext-base\b/);
      expect(field.className).toMatch(/\bsm:text-sm\b/);
      expect(field.className).toMatch(/\bbg-white\b/);
    }
    // One label style: narrow uppercase.
    expect(screen.getByText('Adresse e-mail').className).toMatch(/font-narrow/);

    // Opaque card framed by the neatline only: no map through it, no dialog shadow, no amber.
    const html = container.innerHTML;
    expect(html).not.toMatch(/bg-paper\/95|night-2\/95|shadow-2xl/);
    expect(html).not.toMatch(/amber/);
    const card = screen.getByRole('heading', { level: 1, name: 'Espace Peloton' }).closest('.neatline');
    expect(card?.className).toMatch(/\bbg-white\b/);
  });

  it('gives the recovery links a 44 px target', () => {
    render(<LoginPage />);
    for (const name of [/Oublié/, /Activez votre accès ici/]) {
      expect(screen.getByRole('button', { name }).className).toMatch(/min-h-\[44px\]/);
    }
    expect(screen.getByRole('link', { name: /Retour à l’accueil du club/ }).className).toMatch(/bg-paper\b/);
  });

  it('opens the activation form with an enabled red submit', () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /1re connexion/ }));
    const submit = screen.getByRole('button', { name: /Recevoir le lien par email/ });
    expect(submit).toBeEnabled();
    expect(submit.className).toMatch(/bg-brand/);
  });

  it('titles the expired-link card like the others and keeps its action enabled', async () => {
    render(<AuthActionPage />);
    const title = await screen.findByRole('heading', { level: 1, name: 'Lien expiré ou déjà utilisé' });
    expect(title.className).toMatch(/font-wide/);
    const submit = screen.getByRole('button', { name: /Recevoir un nouveau lien par email/ });
    expect(submit).toBeEnabled();
    expect(submit.className).toMatch(/bg-brand/);
    expect(document.body.innerHTML).not.toMatch(/amber-(400|500|950)|bg-paper\/95/);
    expect(screen.getByRole('link', { name: /Retour à la page de connexion/ }).className).toMatch(
      /min-h-\[44px\]/
    );
  });
});

describe('saturday-ride visitor state (#331)', () => {
  it('shows an EmptyState whose button comes back to the vote after login', () => {
    render(<SaturdayRideView traces={[]} members={[]} activeRides={[]} votes={[]} />);
    expect(screen.getByRole('heading', { name: 'Connexion requise' })).toBeInTheDocument();
    expect(screen.getByText('Connectez-vous pour voter le parcours de samedi.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Se connecter pour voter' })).toHaveAttribute(
      'href',
      '/login?redirect=%2Fsaturday-ride'
    );
  });
});
