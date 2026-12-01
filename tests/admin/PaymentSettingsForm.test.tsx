/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PaymentSettingsForm, {
  type PaymentFormValues,
} from '@/app/admin/commandes/paiements/components/PaymentSettingsForm';

const mocks = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn() }));
vi.mock('@/app/admin/commandes/paiements/actions', () => ({ savePaymentSettingsAction: mocks.save }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const IBAN = 'BE68539007547034';
const EMPTY: PaymentFormValues = {
  beneficiary: '',
  iban: '',
  bic: '',
  ogmPlacement: 'structured',
  cashEnabled: true,
  cashInstructions: '',
  paymentDeadlineDays: '0',
  pickupPlace: 'Place de Blanmont',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
};
const SAVED: PaymentFormValues = { ...EMPTY, beneficiary: 'CC Blanmont', iban: IBAN };

describe('PaymentSettingsForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.save.mockResolvedValue({ success: true });
  });

  it('previews the member payment card with the 1,00 € test QR', async () => {
    render(<PaymentSettingsForm initial={SAVED} updatedAt="2026-12-01T09:00:00.000Z" />);
    expect((screen.getByLabelText(/^IBAN/) as HTMLInputElement).value).toBe(IBAN);
    expect(screen.getByText('Au nom de CC Blanmont')).toBeInTheDocument();
    const qr = await screen.findByRole('img', { name: /qr code de paiement/i });
    await waitFor(() => expect(qr.querySelector('svg')).toBeTruthy());
    expect(screen.getByText('1,00 €')).toBeInTheDocument();
    expect(screen.getByText(/Enregistré le 1 décembre 2026/)).toBeInTheDocument();
  });

  it('flags an invalid IBAN when leaving the field, and clears it while typing', async () => {
    render(<PaymentSettingsForm initial={EMPTY} updatedAt={null} />);
    const iban = screen.getByLabelText(/^IBAN/);
    await userEvent.type(iban, 'BE00123');
    expect(screen.queryByText(/IBAN invalide/)).toBeNull(); // no error while typing
    await userEvent.tab();
    expect(screen.getByText(/IBAN invalide/)).toBeInTheDocument();
    expect(iban).toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(iban, '4');
    expect(screen.queryByText(/IBAN invalide/)).toBeNull();
  });

  it('blocks a half account on save and focuses the field', async () => {
    render(<PaymentSettingsForm initial={EMPTY} updatedAt={null} />);
    await userEvent.type(screen.getByLabelText(/^Bénéficiaire/), 'CC Blanmont');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer les paiements' }));
    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.getByText(/ou videz les deux/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^IBAN/)).toHaveFocus();
  });

  it('saves every setting, with the deadline as a number', async () => {
    render(<PaymentSettingsForm initial={SAVED} updatedAt={null} />);
    await userEvent.click(screen.getByRole('radio', { name: /texte libre/i }));
    await userEvent.click(screen.getByRole('checkbox', { name: /accepter les espèces/i }));
    expect(screen.queryByLabelText(/où et à qui payer/i)).toBeNull();
    const days = screen.getByLabelText(/délai de paiement/i);
    await userEvent.clear(days);
    await userEvent.type(days, '7');
    await userEvent.type(screen.getByLabelText('Email'), 'tresorier@example.org');
    expect(screen.getByText('Modifications non enregistrées.')).toBeInTheDocument();
    expect(screen.getByText(/À régler dans les 7 jours/)).toBeInTheDocument(); // live preview
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer les paiements' }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith({
        ...SAVED,
        ogmPlacement: 'unstructured',
        cashEnabled: false,
        paymentDeadlineDays: 7,
        contactEmail: 'tresorier@example.org',
      })
    );
    expect(mocks.refresh).toHaveBeenCalled();
    expect(await screen.findByText(/Enregistré le/)).toBeInTheDocument();
  });

  it('shows the field the server refused', async () => {
    mocks.save.mockResolvedValue({ success: false, error: 'BIC invalide', field: 'bic' });
    render(<PaymentSettingsForm initial={SAVED} updatedAt={null} />);
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer les paiements' }));
    expect(await screen.findByText('BIC invalide')).toBeInTheDocument();
    expect(screen.getByLabelText(/^BIC/)).toHaveFocus();
  });
});
