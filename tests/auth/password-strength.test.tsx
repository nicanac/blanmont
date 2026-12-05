// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { passwordStrength, passwordStrengthHint } from '@/app/lib/password-strength';
import { PasswordStrengthMeter } from '@/app/components/auth/PasswordStrengthMeter';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('mode=resetPassword&oobCode=abc'),
}));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('../../app/context/AuthContext', () => ({ useAuth: () => ({ login: vi.fn() }) }));
vi.mock('../../app/actions', () => ({ requestAccountActivationAction: vi.fn() }));
vi.mock('../../app/lib/firebase/client', () => ({
  getFirebaseAuth: vi.fn(),
  verifyPasswordResetCode: vi.fn().mockResolvedValue('jean@example.be'),
  confirmPasswordReset: vi.fn(),
  applyActionCode: vi.fn(),
}));

import AuthActionPage from '@/app/auth/action/page';

describe('passwordStrength', () => {
  it('reads nothing for an empty field and faible below 6 characters or on obvious patterns', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('Ab1!')).toBe(1);
    for (const weak of ['aaaaaaaaaa', 'abcdefgh', '12345678', 'Blanmont2026!', 'MotDePasse99']) {
      expect(passwordStrength(weak)).toBe(1);
    }
  });

  it('climbs with length and character variety up to fort', () => {
    expect(passwordStrength('roulerbien')).toBe(1); // 10 lower-case letters
    expect(passwordStrength('roulerbien7')).toBe(2);
    expect(passwordStrength('Roulerbien7')).toBe(3);
    expect(passwordStrength('Rouler-bien-7km')).toBe(4);
  });

  it('gives one hint until the password is fort', () => {
    expect(passwordStrengthHint('roulerbien7', 2)).toBe('Allongez-le : 12 caractères ou plus.');
    expect(passwordStrengthHint('roulerbienlongtemps', 2)).toBe('Mélangez majuscules, chiffres ou symboles.');
    expect(passwordStrengthHint('Rouler-bien-7km', 4)).toBe('');
  });
});

describe('PasswordStrengthMeter', () => {
  it('fills as many of the four segments as the level and reads the level out', () => {
    const { rerender } = render(<PasswordStrengthMeter id="s" password="" />);
    const segments = () => [...screen.getByTestId('password-strength-segments').children];
    expect(segments()).toHaveLength(4);
    expect(segments().filter((s) => s.getAttribute('data-filled') === 'true')).toHaveLength(0);

    rerender(<PasswordStrengthMeter id="s" password="Roulerbien7" />);
    expect(segments().filter((s) => s.getAttribute('data-filled') === 'true')).toHaveLength(3);
    const live = document.getElementById('s');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toHaveTextContent('Robustesse : bon');
  });
});

describe('/auth/action new password', () => {
  it('describes the password field with the strength reading as the member types', async () => {
    render(<AuthActionPage />);
    const field = await screen.findByLabelText('Nouveau mot de passe');
    expect(field).toHaveAttribute('aria-describedby', 'new-password-strength');
    fireEvent.change(field, { target: { value: 'roulerbien7' } });
    expect(document.getElementById('new-password-strength')).toHaveTextContent('Robustesse : moyen');
    fireEvent.change(field, { target: { value: 'Rouler-bien-7km' } });
    expect(document.getElementById('new-password-strength')).toHaveTextContent('Robustesse : fort');
  });
});
