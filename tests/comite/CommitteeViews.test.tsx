/** @vitest-environment jsdom */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ path: '/admin' }));
const run = vi.hoisted(() => ({ now: null as string | null }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.path, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'tres-1', name: 'Marc' }, isLoading: false }) }));
vi.mock('@/app/components/brevet/comite/PracticeStrip', () => ({ usePracticeRun: () => run.now }));

import { CommitteeHint } from '@/app/components/brevet/comite/CommitteeHint';
import { CommitteeHub } from '@/app/components/brevet/comite/CommitteeHub';
import { CommitteeInvite } from '@/app/components/brevet/comite/CommitteeInvite';
import { DEFAULT_ADMIN_ACCESS, type MyAdminAccess } from '@/app/constants/admin-sections';
import type { BrevetProgress } from '@/app/lib/brevet/progress';
import { cardsFor } from '@/app/lib/comite/cards';

const TREASURER: MyAdminAccess = { isAdmin: false, isOwner: false, sections: DEFAULT_ADMIN_ACCESS['Trésorier'] };
const cards = cardsFor(TREASURER);
const stamps = (n: number): BrevetProgress['stamps'] => Object.fromEntries(cards.slice(0, n).map((m) => [m.id, { doneAt: '2027-01-02T09:00:00.000Z', level: 3 as const }]));
const server = vi.fn();
const answer = (progress: BrevetProgress): void => void server.mockImplementation(async () => Response.json({ progress }));

beforeEach(() => {
  localStorage.clear();
  nav.path = '/admin';
  run.now = null;
  server.mockReset();
  answer({ stamps: {}, cards: {} });
  vi.stubGlobal('fetch', server);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the invitation on the dashboard', () => {
  it('counts the stages of the officer, and goes away for good', async () => {
    render(<CommitteeInvite access={TREASURER} />);
    expect(await screen.findByRole('link', { name: 'Découvrir le Brevet du comité' })).toHaveAttribute('href', '/admin/brevet');
    expect(screen.getByRole('complementary')).toHaveTextContent(`${cards.length} étapes`);
    fireEvent.click(screen.getByRole('button', { name: 'Ne plus proposer le Brevet du comité' }));
    expect(screen.queryByRole('complementary')).toBeNull();
    // Only the committee's course is put away: the member keeps the invitation to their own.
    await waitFor(() => expect(server.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true));
    const put = server.mock.calls.find(([, init]) => init?.method === 'PUT')!;
    const { progress } = JSON.parse(String(put[1].body)) as { progress: BrevetProgress };
    expect(progress.committee?.inviteHidden).toBe(true);
    expect(progress.inviteHidden).toBeUndefined();
  });

  it('leads to the next stage, then to the exam, and stops at the diploma', async () => {
    answer({ stamps: {}, cards: {}, committee: { stamps: stamps(2), cards: {} } });
    const first = render(<CommitteeInvite access={TREASURER} />);
    expect(await screen.findByRole('link', { name: 'Continuer' })).toHaveAttribute('href', `/admin/brevet/${cards[2].id}`);
    first.unmount();
    localStorage.clear();
    answer({ stamps: {}, cards: {}, committee: { stamps: stamps(cards.length), cards: {} } });
    render(<CommitteeInvite access={TREASURER} />);
    expect(await screen.findByRole('link', { name: 'Passer l’épreuve' })).toHaveAttribute('href', '/admin/brevet/epreuve');
  });

  it('is not part of the invented club', async () => {
    run.now = 'run-1';
    const { container } = render(<CommitteeInvite access={TREASURER} />);
    await waitFor(() => expect(server).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the hint of a page', () => {
  it('leads to its stage, and stays out of the practice and of the course', () => {
    nav.path = '/admin/commandes/banque';
    const { rerender, container } = render(<CommitteeHint />);
    expect(screen.getByRole('link', { name: 'S’entraîner sur cette page' })).toHaveAttribute('href', '/admin/brevet/banque');
    nav.path = '/admin/brevet';
    rerender(<CommitteeHint key="hub" />);
    expect(container).toBeEmptyDOMElement();
    nav.path = '/admin/commandes/banque';
    run.now = 'run-1';
    rerender(<CommitteeHint key="practice" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the hub', () => {
  it('shows the stages the officer may ride, and only those', async () => {
    answer({ stamps: {}, cards: {}, committee: { stamps: stamps(1), cards: {} } });
    const { container } = render(<CommitteeHub access={TREASURER} name="Marc Josse" objectives={5} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await waitFor(() => expect(container.querySelectorAll('[data-stage-of]')).toHaveLength(cards.length));
    expect(within(container).queryByText('Ouvrir des droits')).toBeNull();
    expect((await screen.findAllByRole('link', { name: new RegExp(`Continuer : ${cards[1].title}`) }))[0]).toHaveAttribute('href', `/admin/brevet/${cards[1].id}`);
  });
});
