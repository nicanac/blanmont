/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import ContactsManager from '@/app/admin/contacts/components/ContactsManager';
import * as contactActions from '@/app/admin/contacts/actions';
import type { ContactRequest } from '@/app/types';
import { pick } from '@/tests/utils/select';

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

const SAMPLE_CONTACTS: ContactRequest[] = [
  {
    id: 'c-new',
    fullName: 'Claire Vermeulen',
    email: 'claire@example.be',
    phone: '+32 472 18 45 90',
    topic: 'adhesion',
    subject: 'Licence FFBC',
    message: 'Comment obtenir ma licence FFBC pour la nouvelle saison ?',
    status: 'new',
    createdAt: '2026-11-29T09:15:00.000Z',
  },
  {
    id: 'c-replied',
    fullName: 'Sophie Janssens',
    email: 'sophie@example.be',
    topic: 'sortie',
    subject: 'Allure groupe BC',
    message: 'Quelle est la vitesse moyenne du groupe BC ?',
    status: 'replied',
    adminNotes: 'Répondu le 23/11.',
    repliedAt: '2026-11-23T11:40:00.000Z',
    repliedBy: 'Secrétaire',
    createdAt: '2026-11-22T15:05:00.000Z',
  },
];

describe('ContactsManager (app/admin/contacts/components/ContactsManager.tsx)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders SheetHeader cartouche, KPI counts, and message rows', () => {
    render(<ContactsManager initialContacts={SAMPLE_CONTACTS} />);

    expect(
      screen.getByRole('heading', { level: 1, name: /Messages de Contact/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Messagerie Club/i)).toBeInTheDocument();
    expect(screen.getByText('Claire Vermeulen')).toBeInTheDocument();
    expect(screen.getByText('Sophie Janssens')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Formulaire public/i })).toHaveAttribute(
      'href',
      '/contact'
    );
  });

  it('filters messages by status pill, topic, and search query', () => {
    render(<ContactsManager initialContacts={SAMPLE_CONTACTS} />);

    fireEvent.click(screen.getByRole('button', { name: /Nouveaux/i }));
    expect(screen.getByText('Claire Vermeulen')).toBeInTheDocument();
    expect(screen.queryByText('Sophie Janssens')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tous/i }));
    pick(screen.getByLabelText(/Filtrer par sujet/i), 'sortie');
    expect(screen.queryByText('Claire Vermeulen')).not.toBeInTheDocument();
    expect(screen.getByText('Sophie Janssens')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Rechercher un message/i), {
      target: { value: 'inexistant' },
    });
    expect(screen.getByText(/Aucun message ne correspond à ces filtres/i)).toBeInTheDocument();
  });

  it('matches a search typed without accents against accented text, and the reverse', () => {
    const accented: ContactRequest[] = [
      { ...SAMPLE_CONTACTS[0], id: 'c-seb', fullName: 'Sébastien Baeyens', email: 'seb@example.be' },
      SAMPLE_CONTACTS[1],
    ];
    render(<ContactsManager initialContacts={accented} />);
    const search = screen.getByLabelText(/Rechercher un message/i);

    // Unaccented query, accented name.
    fireEvent.change(search, { target: { value: 'sebastien' } });
    expect(screen.getByText('Sébastien Baeyens')).toBeInTheDocument();
    expect(screen.queryByText('Sophie Janssens')).not.toBeInTheDocument();

    // Accented, upper-case query against the unaccented message text ("vitesse moyenne").
    fireEvent.change(search, { target: { value: 'VÍTESSE' } });
    expect(screen.getByText('Sophie Janssens')).toBeInTheDocument();
    expect(screen.queryByText('Sébastien Baeyens')).not.toBeInTheDocument();
  });

  it('opens a new message in the native dialog, auto-marks it read, saves notes, and deletes with confirmation', async () => {
    const statusSpy = vi
      .spyOn(contactActions, 'updateContactStatusAction')
      .mockResolvedValue({ success: true });
    const notesSpy = vi
      .spyOn(contactActions, 'updateContactNotesAction')
      .mockResolvedValue({ success: true });
    const deleteSpy = vi
      .spyOn(contactActions, 'deleteContactRequestAction')
      .mockResolvedValue({ success: true });

    render(<ContactsManager initialContacts={SAMPLE_CONTACTS} />);

    const openButtons = screen.getAllByRole('button', { name: /^Ouvrir$/i });
    fireEvent.click(openButtons[0]);

    await waitFor(() => {
      expect(statusSpy).toHaveBeenCalledWith('c-new', 'read');
    });

    const dialog = document.querySelector('dialog')!;
    expect(dialog).toHaveAttribute('open');
    expect(within(dialog).getByText(/Comment obtenir ma licence FFBC/i)).toBeInTheDocument();

    const notesInput = screen.getByLabelText(/Notes internes du comité/i);
    fireEvent.change(notesInput, { target: { value: 'À appeler vendredi' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer les notes/i }));

    await waitFor(() => {
      expect(notesSpy).toHaveBeenCalledWith('c-new', { adminNotes: 'À appeler vendredi' });
    });

    fireEvent.click(screen.getByRole('button', { name: /^Supprimer$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Confirmer$/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('c-new');
      expect(screen.queryByText('Claire Vermeulen')).not.toBeInTheDocument();
    });
  });
});
