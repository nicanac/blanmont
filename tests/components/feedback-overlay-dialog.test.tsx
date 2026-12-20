/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toastSuccess = vi.fn();
vi.mock('sonner', () => ({ toast: { success: (...args: unknown[]) => toastSuccess(...args), error: vi.fn() } }));
vi.mock('@/app/components/feedback/capture', () => ({
  captureViewport: vi.fn(async () => null),
  nextFrame: vi.fn(async () => undefined),
}));

import FeedbackOverlay from '@/app/components/feedback/FeedbackOverlay';

async function openDialog(): Promise<HTMLElement> {
  render(<FeedbackOverlay />);
  fireEvent.click(screen.getByRole('button', { name: 'Donner un avis' }));
  return screen.findByRole('dialog', { hidden: true });
}

describe('FeedbackOverlay dialog', () => {
  beforeEach(() => {
    // jsdom has no <dialog> behaviour: open/close flip the attribute like a browser would.
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
    toastSuccess.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('has a 44 px close button (WCAG 2.5.8) that closes the dialog', async () => {
    await openDialog();
    const close = screen.getByRole('button', { name: 'Fermer', hidden: true });
    expect(close).toHaveClass('size-11');
    const closeDialog = vi.fn();
    HTMLDialogElement.prototype.close = closeDialog;
    fireEvent.click(close);
    expect(closeDialog).toHaveBeenCalledTimes(1);
  });

  it('confirms a sent report in plain French, without an exclamation mark', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ issueNumber: 12 }), { status: 200 })));
    const dialog = await openDialog();
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
    expect(toastSuccess).toHaveBeenCalledWith('Merci, retour envoyé (#12).');
  });
});
