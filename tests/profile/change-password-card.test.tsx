/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { changePasswordAction, requestAccountActivationAction } from '@/app/actions';
import { ChangePasswordCard } from '@/app/components/profile/ChangePasswordCard';
import { LinkSentPanel } from '@/app/components/auth/LinkSentPanel';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/actions', () => ({ changePasswordAction: vi.fn(), requestAccountActivationAction: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

function fill(current: string, next: string): void {
  fireEvent.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));
  fireEvent.change(screen.getByLabelText('Mot de passe actuel'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), { target: { value: next } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le mot de passe' }));
}

describe('« Mot de passe » on the profile', () => {
  it('changes the password in place, then closes and forgets what was typed', async () => {
    vi.mocked(changePasswordAction).mockResolvedValue({ success: true });
    render(<ChangePasswordCard email="zoe@exemple.be" />);
    fill('ancien-1', 'nouveau-1');
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Mot de passe changé')));
    expect(changePasswordAction).toHaveBeenCalledWith({ currentPassword: 'ancien-1', newPassword: 'nouveau-1' });
    fireEvent.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));
    expect(screen.getByLabelText('Mot de passe actuel')).toHaveValue('');
  });

  it('keeps the form open and says why when it is refused', async () => {
    vi.mocked(changePasswordAction).mockResolvedValue({ success: false, error: 'Le mot de passe actuel n’est pas le bon.' });
    render(<ChangePasswordCard email="zoe@exemple.be" />);
    fill('faux', 'nouveau-1');
    expect(await screen.findByRole('alert')).toHaveTextContent('n’est pas le bon');
    expect(screen.getByLabelText('Nouveau mot de passe')).toHaveValue('nouveau-1');
  });

  it('sends a link to the member’s own address when the current one is forgotten', async () => {
    vi.mocked(requestAccountActivationAction).mockResolvedValue({ success: true, message: '' });
    render(<ChangePasswordCard email="zoe@exemple.be" />);
    fireEvent.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));
    fireEvent.click(screen.getByRole('button', { name: /actuel oublié/ }));
    await waitFor(() => expect(requestAccountActivationAction).toHaveBeenCalledWith('zoe@exemple.be', '/profile'));
  });
});

describe('« Regardez vos e-mails »', () => {
  const panel = (sender: string | null) =>
    render(
      <LinkSentPanel email="z@exemple.be" sender={sender} resending={false} onResend={vi.fn()} onSignIn={vi.fn()} onEditEmail={vi.fn()} />
    );

  it('warns about the plain page only when Firebase sends the e-mail', () => {
    const own = panel('no-reply@exemple.be');
    expect(screen.queryByText(/page simple de Google/)).toBeNull();
    own.unmount();
    panel(null);
    expect(screen.getByText(/page simple de Google/)).toBeInTheDocument();
  });
});
