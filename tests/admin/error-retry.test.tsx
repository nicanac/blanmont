/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

const CARD = 'Cette section a rencontré une erreur';
const cut = (): Error => new TypeError('network error');
const fromServer = (): Error & { digest: string } => Object.assign(new Error('server'), { digest: '123456' });

/** Error page of the back office when the answer of a page is cut, as after saving a ride (#655). */
describe('back-office error page', () => {
  let AdminError: typeof import('@/app/admin/error').default;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // A fresh module each time: it remembers the last automatic retry.
    vi.resetModules();
    AdminError = (await import('@/app/admin/error')).default;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks the server again by itself when the answer was cut, without showing the error card', () => {
    const retry = vi.fn();
    render(<AdminError error={cut()} retry={retry} />);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement');
    expect(screen.queryByText(CARD)).not.toBeInTheDocument();
  });

  it('shows the card when that retry fails too, and « Réessayer » asks the server again', () => {
    const retry = vi.fn();
    const { rerender } = render(<AdminError error={cut()} retry={retry} />);
    rerender(<AdminError error={cut()} retry={retry} />);
    expect(screen.getByRole('heading', { name: CARD })).toBeInTheDocument();
    expect(screen.getByText(/vérifiez la liste avant de recommencer/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(retry).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Nouvelle tentative…' })).toBeDisabled();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeEnabled();
  });

  it('never waits for ever: the card shows when the retry brings nothing back', () => {
    render(<AdminError error={cut()} retry={vi.fn()} />);
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByRole('heading', { name: CARD })).toBeInTheDocument();
  });

  it('does not loop: a page that breaks again at once shows its card', () => {
    const retry = vi.fn();
    render(<AdminError error={cut()} retry={retry} />).unmount();
    render(<AdminError error={cut()} retry={retry} />);
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: CARD })).toBeInTheDocument();
  });

  it('shows a server error at once with its code, without retrying by itself', () => {
    const retry = vi.fn();
    render(<AdminError error={fromServer()} retry={retry} />);
    expect(retry).not.toHaveBeenCalled();
    expect(screen.getByText('123456')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('the public error page recovers the same way', async () => {
    const PublicError = (await import('@/app/error')).default;
    const retry = vi.fn();
    const { rerender } = render(<PublicError error={cut()} retry={retry} />);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement');
    rerender(<PublicError error={cut()} retry={retry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(retry).toHaveBeenCalledTimes(2);
  });
});
