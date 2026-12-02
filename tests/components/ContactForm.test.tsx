/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import ContactForm from '@/app/contact/ContactForm';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentPropsWithoutRef<'a'> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe('ContactForm (app/contact/ContactForm.tsx)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders accessible labels, radio group topics, and initial aria-invalid="false"', () => {
    render(<ContactForm />);

    const fullName = screen.getByLabelText(/Nom et prénom/i);
    const email = screen.getByLabelText(/Adresse e-mail/i);
    const subject = screen.getByLabelText(/^Objet/i);
    const message = screen.getByLabelText(/Votre message/i);

    expect(fullName).toHaveAttribute('aria-invalid', 'false');
    expect(email).toHaveAttribute('aria-invalid', 'false');
    expect(subject).toHaveAttribute('aria-invalid', 'false');
    expect(message).toHaveAttribute('aria-invalid', 'false');

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(5);
    expect(screen.getByRole('radio', { name: /Question générale/i })).toBeChecked();
  });

  it('validates dirty fields on blur and clears errors as soon as valid on input', () => {
    render(<ContactForm />);

    const email = screen.getByLabelText(/Adresse e-mail/i);
    // Blurring untouched field does not show premature error
    fireEvent.blur(email);
    expect(email).toHaveAttribute('aria-invalid', 'false');

    // Editing with invalid email then blurring shows error
    fireEvent.change(email, { target: { value: 'jean@' } });
    fireEvent.blur(email);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/Erreur\s*:\s*Veuillez saisir une adresse e-mail valide/i)).toBeInTheDocument();

    // Fixing email clears error immediately on input
    fireEvent.change(email, { target: { value: 'jean@exemple.be' } });
    expect(email).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByText(/Erreur\s*:\s*Veuillez saisir une adresse e-mail valide/i)).not.toBeInTheDocument();
  });

  it('focuses the first invalid field when submitting an incomplete form', () => {
    render(<ContactForm />);

    fireEvent.click(screen.getByRole('button', { name: /Envoyer le message/i }));

    const fullName = screen.getByLabelText(/Nom et prénom/i);
    expect(fullName).toHaveFocus();
    expect(fullName).toHaveAttribute('aria-invalid', 'true');
  });

  it('submits valid data to POST /api/contact and shows the confirmation panel', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, id: 'contact_42' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<ContactForm />);

    fireEvent.change(screen.getByLabelText(/Nom et prénom/i), {
      target: { value: 'Luc Martin' },
    });
    fireEvent.change(screen.getByLabelText(/Adresse e-mail/i), {
      target: { value: 'luc.martin@exemple.be' },
    });
    fireEvent.click(screen.getByRole('radio', { name: /Adhésion & cotisation/i }));
    fireEvent.change(screen.getByLabelText(/^Objet/i), {
      target: { value: 'Question cotisation' },
    });
    fireEvent.change(screen.getByLabelText(/Votre message/i), {
      target: { value: 'Bonjour, comment s’inscrire pour la saison 2027 ?' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Envoyer le message/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Merci Luc Martin/i);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/contact',
      expect.objectContaining({
        method: 'POST',
      })
    );
    expect(screen.getByRole('link', { name: /Réserver une sortie d'essai/i })).toHaveAttribute(
      'href',
      '/rejoindre'
    );
  });
});
