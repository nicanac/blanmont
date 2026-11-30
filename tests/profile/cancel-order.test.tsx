/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '@/app/lib/errors';

const getSessionUser = vi.fn();
const cancelOrderForMember = vi.fn();
const revalidatePath = vi.fn();
const refresh = vi.fn();
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: (...a: unknown[]) => getSessionUser(...a) }));
vi.mock('@/app/lib/firebase/equipment-orders', () => ({
  cancelOrderForMember: (...a: unknown[]) => cancelOrderForMember(...a),
}));

import { cancelMyOrderAction } from '@/app/profile/commandes/actions';
import CancelOrderButton from '@/app/profile/commandes/CancelOrderButton';

describe('cancelMyOrderAction', () => {
  beforeEach(() => {
    [getSessionUser, cancelOrderForMember, revalidatePath].forEach((m) => m.mockReset());
    getSessionUser.mockResolvedValue({ id: 'member-7', name: 'Jean' });
    cancelOrderForMember.mockResolvedValue({});
  });

  it('refuses an anonymous visitor', async () => {
    getSessionUser.mockResolvedValue(null);
    expect((await cancelMyOrderAction('order_1')).success).toBe(false);
    expect(cancelOrderForMember).not.toHaveBeenCalled();
  });

  it('rejects an invalid id', async () => {
    expect(await cancelMyOrderAction('../x')).toEqual({ success: false, error: 'Paramètres invalides' });
    expect(cancelOrderForMember).not.toHaveBeenCalled();
  });

  it('cancels as the session member and revalidates the list', async () => {
    expect(await cancelMyOrderAction('order_1')).toEqual({ success: true });
    expect(cancelOrderForMember).toHaveBeenCalledWith('order_1', 'member-7');
    expect(revalidatePath).toHaveBeenCalledWith('/profile/commandes');
  });

  it('relays a refusal (paid, not yours) and hides unexpected errors', async () => {
    cancelOrderForMember.mockRejectedValueOnce(new ValidationError('déjà payée'));
    expect(await cancelMyOrderAction('order_1')).toEqual({ success: false, error: 'déjà payée' });
    cancelOrderForMember.mockRejectedValueOnce(new NotFoundError('Commande introuvable'));
    expect(await cancelMyOrderAction('order_1')).toEqual({ success: false, error: 'Commande introuvable' });

    vi.spyOn(console, 'error').mockImplementation(() => {});
    cancelOrderForMember.mockRejectedValueOnce(new Error('RTDB secret detail'));
    expect(await cancelMyOrderAction('order_1')).toEqual({
      success: false,
      error: 'Impossible d’annuler la commande. Réessayez plus tard.',
    });
  });
});

describe('CancelOrderButton', () => {
  beforeEach(() => {
    [toast.success, toast.error, refresh, getSessionUser, cancelOrderForMember].forEach((m) => m.mockReset());
    getSessionUser.mockResolvedValue({ id: 'member-7', name: 'Jean' });
    cancelOrderForMember.mockResolvedValue({});
  });

  it('does nothing when the member declines the confirmation', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<CancelOrderButton orderId="order_1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(cancelOrderForMember).not.toHaveBeenCalled();
  });

  it('cancels after confirmation, then toasts and refreshes', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<CancelOrderButton orderId="order_1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(cancelOrderForMember).toHaveBeenCalledWith('order_1', 'member-7');
    expect(toast.success).toHaveBeenCalledWith('Commande annulée');
  });

  it('shows the error and does not refresh when the cancel is refused', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    cancelOrderForMember.mockRejectedValue(new ValidationError('déjà payée'));
    render(<CancelOrderButton orderId="order_1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('déjà payée'));
    expect(refresh).not.toHaveBeenCalled();
  });
});
