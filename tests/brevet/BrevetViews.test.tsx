// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

const auth = vi.hoisted(() => ({ user: null as null | { id: string; name: string }, isLoading: false }));
const nav = vi.hoisted(() => ({ path: '/calendrier' }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.path }));

import { BrevetInvite } from '@/app/components/brevet/BrevetInvite';
import { Certificate } from '@/app/components/brevet/Certificate';
import { HowToList } from '@/app/components/brevet/HowToList';
import { PracticeHint } from '@/app/components/brevet/PracticeHint';
import { MembersReview } from '@/app/components/brevet/MembersReview';
import PushSettings from '@/app/components/pwa/PushSettings';
import { CATALOGUE } from '@/app/lib/brevet/catalogue';
import { setPractice } from '@/app/lib/brevet/gate';
import { HOWTOS } from '@/app/lib/brevet/howto';
import { MISSIONS } from '@/app/lib/brevet/missions';
import type { BrevetProgress } from '@/app/lib/brevet/progress';
import { frenchTypography } from '@/app/utils/format';

const stamps = (n: number): BrevetProgress['stamps'] =>
  Object.fromEntries(CATALOGUE.slice(0, n).map((m) => [m.id, { doneAt: '2027-01-02T09:00:00.000Z', level: 3 as const }]));
const keep = (who: string, p: BrevetProgress): void => localStorage.setItem(`brevet:progress:${who}`, JSON.stringify(p));
const server = vi.fn();

beforeEach(() => {
  localStorage.clear();
  Object.assign(auth, { user: null, isLoading: false });
  nav.path = '/calendrier';
  server.mockReset().mockImplementation(async () => Response.json({ progress: { stamps: {}, cards: {} } }));
  vi.stubGlobal('fetch', server);
});
afterEach(() => {
  cleanup();
  setPractice(null);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the invitation', () => {
  it('waits for the club’s copy, then asks a member once', async () => {
    auth.user = { id: 'm1', name: 'Julie' };
    render(<BrevetInvite />);
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(await screen.findByRole('link', { name: 'Découvrir le Brevet' })).toHaveAttribute('href', '/brevet');
    fireEvent.click(screen.getByRole('button', { name: 'Ne plus proposer le Brevet' }));
    expect(screen.queryByRole('complementary')).toBeNull();
    await waitFor(() => expect(server.mock.calls.some(([, init]) => init?.method === 'PUT' && String(init.body).includes('"inviteHidden":true'))).toBe(true));
  });

  it('leads to the next control', async () => {
    auth.user = { id: 'm1', name: 'Julie' };
    server.mockImplementation(async () => Response.json({ progress: { stamps: stamps(5), cards: {} } }));
    render(<BrevetInvite />);
    expect(await screen.findByRole('link', { name: 'Continuer' })).toHaveAttribute('href', '/brevet/parcours');
  });

  it('says nothing to a visitor, to a finisher, or when the club cannot be read', async () => {
    const { unmount } = render(<BrevetInvite />);
    await waitFor(() => expect(localStorage.length).toBeGreaterThan(0));
    expect(screen.queryByRole('complementary')).toBeNull();
    unmount();
    auth.user = { id: 'm1', name: 'Julie' };
    server.mockImplementation(async () => new Response('', { status: 500 }));
    render(<BrevetInvite />);
    await waitFor(() => expect(server).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});

describe('progress of a visitor who signs in', () => {
  it('goes to the club with them', async () => {
    keep('visiteur', { stamps: stamps(2), cards: {} });
    auth.user = { id: 'm1', name: 'Julie' };
    render(<BrevetInvite />);
    await waitFor(() => expect(server.mock.calls.find(([, init]) => init?.method === 'PUT')).toBeTruthy());
    const [, init] = server.mock.calls.find(([, i]) => i?.method === 'PUT')!;
    expect(Object.keys(JSON.parse(String(init.body)).progress.stamps)).toEqual(['se-reperer', 'profil']);
    await waitFor(() => expect(localStorage.getItem('brevet:progress:visiteur')).toBeNull());
  });
});

describe('the page hint', () => {
  it('leads to the mission of the page, and stays out of the practice', () => {
    const { rerender, container } = render(<PracticeHint />);
    expect(screen.getByRole('link', { name: 'S’entraîner sur cette page' })).toHaveAttribute('href', '/brevet/calendrier');
    nav.path = '/contact';
    rerender(<PracticeHint key="contact" />);
    expect(container).toBeEmptyDOMElement();
    nav.path = '/calendrier';
    setPractice({});
    rerender(<PracticeHint key="practice" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the notifications of this device', () => {
  it('are out of reach during the practice', () => {
    vi.stubEnv('NEXT_PUBLIC_PUSH_ENABLED', '1');
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'x');
    setPractice({});
    expect(render(<PushSettings />).container).toBeEmptyDOMElement();
  });
});

describe('the diploma', () => {
  it('is printed with the name a visitor types', async () => {
    keep('visiteur', { stamps: stamps(11), cards: {}, exam: { passedAt: '2027-01-02T09:00:00.000Z', score: 90 } });
    const print = vi.fn();
    vi.stubGlobal('print', print);
    render(<Certificate />);
    fireEvent.change(await screen.findByLabelText('Nom à écrire sur le diplôme'), { target: { value: 'Camille Lambert' } });
    expect(screen.getByText('Camille Lambert')).toBeInTheDocument();
    expect(screen.getByText('Blanmont, le 2 janvier 2027')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /^Tampon de/ })).toHaveLength(12);
    fireEvent.click(screen.getByRole('button', { name: 'Imprimer' }));
    expect(print).toHaveBeenCalled();
  });

  it('cannot be printed before the exam', async () => {
    render(<Certificate />);
    expect(await screen.findByRole('link', { name: 'Passer l’épreuve' })).toHaveAttribute('href', '/brevet/epreuve');
    expect(screen.queryByRole('button', { name: 'Imprimer' })).toBeNull();
  });
});

describe('the review', () => {
  it('asks what is due, keeps the answers and names what to see again', async () => {
    const [first, second] = MISSIONS[2].questions;
    keep('visiteur', { stamps: {}, cards: { [first.id]: { box: 1, due: '2020-01-01' }, [second.id]: { box: 0, due: '2020-01-02' } } });
    render(<MembersReview />);
    fireEvent.click(await screen.findByRole('button', { name: 'C’est parti' }));
    expect(screen.getByRole('heading', { name: frenchTypography(first.ask) })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(first.options[first.answer].slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }));
    expect(screen.getByText('Exact.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Question suivante' }));
    const wrong = document.querySelector<HTMLButtonElement>(`button[data-answer="${second.answer === 0 ? 1 : 0}"]`)!;
    fireEvent.click(wrong);
    expect(screen.getByText('Pas tout à fait.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    expect(screen.getByRole('heading', { name: '1 sur 2' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Revoir : ${MISSIONS[2].title}` })).toBeInTheDocument();
    const { cards } = JSON.parse(localStorage.getItem('brevet:progress:visiteur')!) as BrevetProgress;
    expect(cards[first.id].box).toBe(2);
    expect(cards[second.id].box).toBe(0);
  });

  it('explains where the questions come from when there are none', async () => {
    render(<MembersReview />);
    expect(await screen.findByRole('heading', { name: 'Pas encore de question' })).toBeInTheDocument();
  });
});

describe('« Comment faire… »', () => {
  it('opens the only answer, and offers the committee when there is none', () => {
    render(<HowToList entries={HOWTOS} placeholder="Une question" onNone={<a href="/contact">posez la question au comité</a>} />);
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'cadenas' } });
    expect(document.querySelectorAll('details')).toHaveLength(1);
    expect(document.querySelector('details')).toHaveAttribute('open');
    fireEvent.change(search, { target: { value: 'zzzz' } });
    expect(screen.getByRole('link', { name: 'posez la question au comité' })).toHaveAttribute('href', '/contact');
  });
});
