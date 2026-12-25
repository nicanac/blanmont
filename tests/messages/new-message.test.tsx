/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('next/image', () => ({
  default: ({ alt, src }: { alt: string; src: string }) => <img alt={alt} src={src} />,
}));
const redirectSpy = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  })
);
vi.mock('next/navigation', () => ({ usePathname: () => '/', redirect: redirectSpy }));
const session = vi.hoisted(() => ({ current: { id: 'm-self', name: 'Moi' } as { id: string; name: string } | null }));
vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: vi.fn(async () => session.current) }));
const getMessageContacts = vi.hoisted(() => vi.fn());
vi.mock('@/app/lib/messages/contacts', () => ({ getMessageContacts }));

import NewMessagePage from '@/app/messages/nouveau/page';
import ContactPicker from '@/app/messages/nouveau/ContactPicker';

const CONTACTS = [
  { id: 'm-helene', name: 'Hélène Martin' },
  { id: 'm-jean', name: 'Jean Dupont' },
  { id: 'm-anne', name: 'Anne Dupont' },
];

describe('/messages/nouveau', () => {
  beforeEach(() => {
    session.current = { id: 'm-self', name: 'Moi' };
    getMessageContacts.mockReset();
    getMessageContacts.mockResolvedValue(CONTACTS);
  });

  it('sends a visitor to the login page and back here after signing in', async () => {
    session.current = null;
    await expect(NewMessagePage()).rejects.toThrow('NEXT_REDIRECT /login?redirect=%2Fmessages%2Fnouveau');
    expect(getMessageContacts).not.toHaveBeenCalled();
  });

  it('lists the members the signed-in member may write to, never themselves by construction', async () => {
    render(await NewMessagePage());
    expect(getMessageContacts).toHaveBeenCalledWith('m-self');
    expect(screen.getByRole('heading', { level: 1, name: 'Nouveau message' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Messages/ })).toHaveAttribute('href', '/messages');
    expect(screen.getByRole('status')).toHaveTextContent('3 membres');
  });

  it('opens the conversation of the chosen member', async () => {
    render(await NewMessagePage());
    expect(screen.getByRole('link', { name: /Hélène Martin/ })).toHaveAttribute('href', '/messages/m-helene');
  });
});

describe('ContactPicker', () => {
  it('finds a member without caring for accents or case, and counts the results for a screen reader', () => {
    render(<ContactPicker contacts={CONTACTS} />);
    const search = screen.getByRole('searchbox', { name: 'Rechercher un membre' });
    fireEvent.change(search, { target: { value: 'HELENE' } });
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Hélène Martin/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 membre');
  });

  it('says so when nobody matches, and shows everybody again when the search is cleared', () => {
    render(<ContactPicker contacts={CONTACTS} />);
    const search = screen.getByRole('searchbox', { name: 'Rechercher un membre' });
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByRole('status')).toHaveTextContent('Aucun membre ne correspond.');
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getAllByRole('link')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('3 membres');
  });

  it('matches on any part of the name', () => {
    render(<ContactPicker contacts={CONTACTS} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dupont' } });
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/messages/m-jean', '/messages/m-anne']);
  });
});
