/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DirectMessage } from '@/app/lib/messages/model';

const sendMessageAction = vi.hoisted(() => vi.fn());
const getThreadAction = vi.hoisted(() => vi.fn());
vi.mock('@/app/actions/messages', () => ({ sendMessageAction, getThreadAction }));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import Thread from '@/app/messages/[memberId]/Thread';

const SELF = 'm-self';
const OTHER = { id: 'm-anne', name: 'Anne Dupont' };

const message = (id: string, senderId: string, text: string, createdAt: string): DirectMessage => ({
  id,
  senderId,
  text,
  createdAt,
});

const OPENING: DirectMessage[] = [
  message('a1', OTHER.id, 'On part à 8 h 30 ?', '2026-12-12T08:00:00.000Z'),
  message('a2', SELF, 'Oui, Place de la Féchère.', '2026-12-12T08:05:00.000Z'),
];

function mount(props: Partial<React.ComponentProps<typeof Thread>> = {}) {
  return render(<Thread selfId={SELF} other={OTHER} initialMessages={OPENING} initialTrace={null} {...props} />);
}

describe('Thread (a private conversation)', () => {
  beforeEach(() => {
    // jsdom has no layout, no ResizeObserver, no SVG path length and no Web Animations.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        disconnect(): void {}
        unobserve(): void {}
      }
    );
    window.matchMedia = ((query: string) => ({
      matches: false, // fine pointer, motion allowed
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      onchange: null,
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    (SVGElement.prototype as unknown as { getTotalLength: () => number }).getTotalLength = () => 120;
    Element.prototype.animate = vi.fn(() => ({}) as Animation);
    // The thread stays quiet unless a test asks for the poll.
    getThreadAction.mockResolvedValue({ ok: true, messages: OPENING });
    sendMessageAction.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('names the log, tells who wrote what to a screen reader, and puts each message on its side', () => {
    mount();
    const log = screen.getByRole('log', { name: 'Conversation avec Anne Dupont' });
    expect(log).toHaveAttribute('tabindex', '0'); // keyboard-scrollable
    const items = log.querySelectorAll('li:not(.sticky)');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Anne Dupont : On part à 8 h 30 ?');
    expect(items[1]).toHaveTextContent('Vous : Oui, Place de la Féchère.');
    expect(items[0].className).toContain('justify-start');
    expect(items[1].className).toContain('justify-end');
    // One heading for the day, both messages under it.
    expect(log.querySelectorAll('li.sticky')).toHaveLength(1);
  });

  it('opens an empty conversation on an invitation to write first', () => {
    mount({ initialMessages: [] });
    expect(screen.getByText('Aucun message pour l’instant. Écrivez le premier à Anne Dupont.')).toBeInTheDocument();
  });

  it('refuses an empty message in a live region and keeps focus in the field', () => {
    mount();
    fireEvent.submit(screen.getByRole('textbox', { name: 'Message à Anne Dupont' }).closest('form') as HTMLFormElement);
    expect(screen.getByRole('alert')).toHaveTextContent('Écrivez votre message.');
    expect(sendMessageAction).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Message à Anne Dupont' })).toHaveFocus();
  });

  it('sends the text to the other member, shows it at the bottom and clears the field', async () => {
    sendMessageAction.mockResolvedValue({
      ok: true,
      message: message('a3', SELF, 'À samedi !', '2026-12-12T09:00:00.000Z'),
    });
    mount();
    const field = screen.getByRole('textbox', { name: 'Message à Anne Dupont' });
    fireEvent.change(field, { target: { value: 'À samedi !' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer/ }));

    await waitFor(() => expect(screen.getAllByText(/À samedi !/).length).toBeGreaterThan(0));
    const form = sendMessageAction.mock.calls[0][0] as FormData;
    expect(form.get('recipientId')).toBe(OTHER.id);
    expect(form.get('text')).toBe('À samedi !');
    expect(form.get('traceId')).toBeNull();
    await waitFor(() => expect(field).toHaveValue(''));
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('shows the server’s refusal and keeps the typed text', async () => {
    sendMessageAction.mockResolvedValue({ ok: false, error: 'Votre message n’a pas pu être envoyé. Réessayez dans un instant.' });
    mount();
    const field = screen.getByRole('textbox', { name: 'Message à Anne Dupont' });
    fireEvent.change(field, { target: { value: 'Salut' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Votre message n’a pas pu être envoyé');
    expect(field).toHaveValue('Salut');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    // Typing again clears the error.
    fireEvent.change(field, { target: { value: 'Salut !' } });
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('counts the characters left only when the end is near', () => {
    mount();
    const field = screen.getByRole('textbox', { name: 'Message à Anne Dupont' });
    expect(screen.queryByText(/caractères? restants?/)).not.toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'x'.repeat(1900) } });
    expect(screen.getByText('100 caractères restants')).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'x'.repeat(1999) } });
    expect(screen.getByText('1 caractère restant')).toBeInTheDocument();
  });

  it('sends on Enter with a keyboard, goes to the next line on Shift+Enter', async () => {
    sendMessageAction.mockResolvedValue({ ok: true, message: message('a3', SELF, 'ok', '2026-12-12T09:00:00.000Z') });
    mount();
    const field = screen.getByRole('textbox', { name: 'Message à Anne Dupont' });
    // jsdom has no requestSubmit: route it through the form's submit event like a browser does.
    const form = field.closest('form') as HTMLFormElement;
    form.requestSubmit = () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fireEvent.change(field, { target: { value: 'ok' } });

    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true });
    expect(sendMessageAction).not.toHaveBeenCalled();

    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => expect(sendMessageAction).toHaveBeenCalledTimes(1));
  });

  it('leaves Enter alone on a touch screen: the button sends', () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes('pointer: coarse'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    mount();
    const field = screen.getByRole('textbox', { name: 'Message à Anne Dupont' });
    const notPrevented = fireEvent.keyDown(field, { key: 'Enter' });
    expect(notPrevented).toBe(true); // default kept: a new line
    expect(sendMessageAction).not.toHaveBeenCalled();
  });

  it('attaches a trace to the next message, and lets the writer drop it', async () => {
    mount({ initialTrace: { id: 'trace_42', name: 'Boucle de Chastre' } });
    expect(screen.getByText('À propos du parcours Boucle de Chastre')).toBeInTheDocument();
    const form = screen.getByRole('textbox', { name: 'Message à Anne Dupont' }).closest('form') as HTMLFormElement;
    expect((form.elements.namedItem('traceId') as HTMLInputElement).value).toBe('trace_42');

    fireEvent.click(screen.getByRole('button', { name: 'Ne plus joindre le parcours Boucle de Chastre' }));
    expect(screen.queryByText('À propos du parcours Boucle de Chastre')).not.toBeInTheDocument();
    expect(form.elements.namedItem('traceId')).toBeNull();
  });

  it('links a message about a trace to that trace', () => {
    mount({
      initialMessages: [{ ...message('t1', OTHER.id, 'Belle sortie', '2026-12-12T08:00:00.000Z'), trace: { id: 'trace_42', name: 'Boucle de Chastre' } }],
    });
    expect(screen.getByRole('link', { name: /Parcours · Boucle de Chastre/ })).toHaveAttribute('href', '/traces/trace_42');
  });

  it('polls for new messages every 10 s while the tab is visible and merges them without duplicates', async () => {
    vi.useFakeTimers();
    getThreadAction.mockResolvedValue({
      ok: true,
      messages: [...OPENING, message('a3', OTHER.id, 'Je prends le gravel', '2026-12-12T09:00:00.000Z')],
    });
    mount();
    expect(getThreadAction).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(getThreadAction).toHaveBeenCalledWith(OTHER.id);
    expect(screen.getByText('Je prends le gravel')).toBeInTheDocument();
    // The two opening messages were not repeated by the merge.
    expect(screen.getAllByText('On part à 8 h 30 ?')).toHaveLength(1);
  });
});
