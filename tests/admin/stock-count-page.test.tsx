/** @vitest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ saveCountAction: vi.fn(), replace: vi.fn(), refresh: vi.fn(), error: vi.fn(), success: vi.fn() }));
vi.mock('@/app/admin/equipements/inventaire/actions', () => ({ saveCountAction: mocks.saveCountAction }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, replace: mocks.replace }) }));
vi.mock('sonner', () => ({ toast: { error: mocks.error, success: mocks.success } }));

import StockCountClient from '@/app/admin/equipements/inventaire/StockCountClient';

const articles = [
  { id: 'JER', name: 'Maillot', sizes: [{ size: 'M', stock: 5, reserved: 1 }, { size: 'L', stock: 0, reserved: 0 }] },
  { id: 'VES', name: 'Veste', sizes: [{ size: 'L', stock: 55, reserved: 0 }] },
];
const cell = (name: RegExp) => screen.getByRole('spinbutton', { name }) as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'Enregistrer le comptage' }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('confirm', () => true);
  mocks.saveCountAction.mockResolvedValue({ success: true, saved: 1, moved: [] });
});

describe('Compter le stock', () => {
  it('starts from the shelf and saves only what changed, reserved pieces set aside', async () => {
    render(<StockCountClient articles={articles} proposed={null} />);
    expect(cell(/^M, Maillot/).value).toBe('6');
    expect(screen.getByText('1 réservée')).toBeTruthy();
    expect(save().disabled).toBe(true);
    fireEvent.change(cell(/^M, Maillot/), { target: { value: '3' } });
    expect(screen.getByText('avant : 6')).toBeTruthy();
    await userEvent.click(save());
    expect(mocks.saveCountAction).toHaveBeenCalledWith([{ equipmentId: 'JER', changes: [{ size: 'M', from: 5, to: 2 }] }]);
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('shows a count brought by a link and forgets the link once saved', async () => {
    const counts = { 'JER|M': '0', 'JER|L': '2', 'VES|L': '0' };
    render(<StockCountClient articles={articles} proposed={{ counts, unknown: ['OLD L 1'] }} />);
    expect(screen.getByText(/OLD L 1/)).toBeTruthy();
    expect(mocks.saveCountAction).not.toHaveBeenCalled();
    await userEvent.click(save());
    expect(mocks.saveCountAction).toHaveBeenCalledWith([
      { equipmentId: 'JER', changes: [{ size: 'M', from: 5, to: 0 }, { size: 'L', from: 0, to: 2 }] },
      { equipmentId: 'VES', changes: [{ size: 'L', from: 55, to: 0 }] },
    ]);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/admin/equipements/inventaire'));
  });

  it('keeps the count when an article moved, and refuses an empty cell', async () => {
    mocks.saveCountAction.mockResolvedValue({ success: true, saved: 0, moved: ['Maillot'] });
    render(<StockCountClient articles={articles} proposed={null} />);
    await userEvent.click(screen.getByRole('button', { name: 'Tout mettre à zéro' }));
    await userEvent.click(save());
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining('Maillot')));
    expect(cell(/^L, Veste/).value).toBe('0');
    fireEvent.change(cell(/^L, Veste/), { target: { value: '' } });
    expect(save().disabled).toBe(true);
  });
});
