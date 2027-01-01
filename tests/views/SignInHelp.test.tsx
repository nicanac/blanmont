/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({
  query: '',
  push: vi.fn(),
  loginWithReason: vi.fn(),
  login: vi.fn(),
  activate: vi.fn(),
  session: vi.fn(),
  confirm: vi.fn(),
}));

const router = { replace: vi.fn(), push: m.push };
vi.mock('next/navigation', () => ({
  usePathname: () => '/login',
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(m.query),
}));
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: false, isLoading: false, loginWithReason: m.loginWithReason, login: m.login }),
}));
vi.mock('@/app/actions', () => ({
  requestAccountActivationAction: m.activate,
  getCurrentSessionUserAction: m.session,
}));
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));
vi.mock('@/app/lib/firebase/client', () => ({
  getFirebaseAuth: () => ({}),
  verifyPasswordResetCode: () => Promise.resolve('ana@example.be'),
  confirmPasswordReset: m.confirm,
  applyActionCode: vi.fn(),
}));

import LoginPage from '@/app/login/page';
import AuthActionPage from '@/app/auth/action/page';

const type = (label: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};

beforeEach(() => {
  vi.clearAllMocks();
  m.query = '';
  m.activate.mockResolvedValue({ success: true, message: 'ok', sender: 'no-reply@club.example' });
  m.session.mockResolvedValue(null);
  m.confirm.mockResolvedValue(undefined);
});
afterEach(() => vi.useRealTimers());

describe('login page', () => {
  it('shows and hides the password', () => {
    render(<LoginPage />);
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('type', 'password');
    press('Afficher le mot de passe');
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('type', 'text');
    press('Masquer le mot de passe');
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('type', 'password');
  });

  it('offers a new password after two refusals, and sends the link in one press', async () => {
    m.query = 'redirect=%2Fsondage';
    m.loginWithReason.mockResolvedValue({ ok: false, reason: 'invalid_credentials' });
    render(<LoginPage />);
    type('Adresse e-mail', 'ana@example.be');
    type('Mot de passe', 'wrong-one');
    press('Se connecter');
    await screen.findByRole('alert');
    expect(screen.queryByText('Toujours bloqué ?')).toBeNull();
    press('Se connecter');
    await screen.findByText('Toujours bloqué ?');
    expect(screen.getByRole('link', { name: /aide au club/ })).toHaveAttribute('href', '/contact');

    press('Nouveau mot de passe');
    await screen.findByRole('heading', { name: 'Regardez vos e-mails' });
    expect(m.activate).toHaveBeenCalledWith('ana@example.be', '/sondage');
  });

  it('does not count a site failure as a wrong password', async () => {
    m.loginWithReason.mockResolvedValue({ ok: false, reason: 'unavailable' });
    render(<LoginPage />);
    type('Adresse e-mail', 'ana@example.be');
    type('Mot de passe', 'right-one');
    for (const calls of [1, 2, 3]) {
      press('Se connecter');
      await waitFor(() => expect(m.loginWithReason).toHaveBeenCalledTimes(calls));
      await screen.findByRole('button', { name: 'Se connecter' });
    }
    expect(screen.queryByText('Toujours bloqué ?')).toBeNull();
  });
});

describe('back from the page where the password was chosen', () => {
  it('says the password is saved and what is left to do', () => {
    m.query = 'motdepasse=choisi&redirect=%2Fsondage';
    render(<LoginPage />);
    expect(screen.getByTestId('login-context')).toHaveTextContent('Votre mot de passe est enregistré. Connectez-vous avec.');
  });
});

describe('« Regardez vos e-mails »', () => {
  const askForLink = async (): Promise<void> => {
    render(<LoginPage />);
    press(/1re connexion/);
    type('Adresse e-mail du membre', ' ana@example.be ');
    await act(async () => press(/Recevoir le lien par email/));
  };

  it('replaces the form, and lets the e-mail be sent again after a minute', async () => {
    vi.useFakeTimers();
    await askForLink();
    expect(screen.getByText('ana@example.be')).toBeInTheDocument();
    expect(screen.getByText(/spams/)).toBeInTheDocument();
    expect(screen.getByText('no-reply@club.example')).toBeInTheDocument();
    expect(screen.queryByLabelText('Adresse e-mail du membre')).toBeNull();
    expect(screen.getByRole('button', { name: /Renvoyer dans 60 s/ })).toBeDisabled();

    act(() => void vi.advanceTimersByTime(60_000));
    await act(async () => press('Renvoyer l’e-mail'));
    expect(m.activate).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: /dans 60 s/ })).toBeDisabled();
  });

  it('goes back to the form to correct the address, and to the login with the address kept', async () => {
    await askForLink();
    press('Corriger l’adresse');
    expect(screen.getByLabelText('Adresse e-mail du membre')).toHaveValue('ana@example.be');
    await act(async () => press(/Recevoir le lien par email/));
    await act(async () => press('J’ai mon mot de passe'));
    expect(screen.getByLabelText('Adresse e-mail')).toHaveValue('ana@example.be');
  });

  it('stays on the form when the e-mail could not be sent', async () => {
    m.activate.mockResolvedValue({ success: false, message: 'Pas envoyé.' });
    await askForLink();
    expect(screen.getByText('Pas envoyé.')).toBeInTheDocument();
    expect(screen.getByLabelText('Adresse e-mail du membre')).toBeInTheDocument();
  });
});

describe('choosing a password', () => {
  const choose = async (): Promise<void> => {
    render(<AuthActionPage />);
    fireEvent.change(await screen.findByLabelText('Nouveau mot de passe'), { target: { value: 'velo-rouge-7' } });
    type('Confirmer le mot de passe', 'velo-rouge-7');
    await act(async () => press(/Enregistrer mon mot de passe/));
  };

  it('brings the member back to the page they came from', async () => {
    m.query = `mode=resetPassword&oobCode=abc&continueUrl=${encodeURIComponent('https://club.example/login?redirect=%2Fsondage')}`;
    m.login.mockResolvedValue(true);
    await choose();
    expect(await screen.findByRole('link', { name: 'Continuer' })).toHaveAttribute('href', '/sondage');
    await waitFor(() => expect(m.push).toHaveBeenCalledWith('/sondage'), { timeout: 3000 });
  });

  it('offers a new link when this one has run out meanwhile', async () => {
    m.query = 'mode=resetPassword&oobCode=abc';
    m.confirm.mockRejectedValue(Object.assign(new Error('Firebase: Error'), { code: 'auth/expired-action-code' }));
    await choose();
    expect(await screen.findByRole('heading', { name: 'Lien expiré ou déjà utilisé' })).toBeInTheDocument();
  });
});
