/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PrefillEventsPage from '@/app/admin/events/prefill/page';
import * as actions from '@/app/admin/events/prefill/actions';

vi.mock('@/app/admin/events/prefill/actions', () => ({
  previewPrefillAction: vi.fn(),
  savePrefillAction: vi.fn(),
}));
vi.mock('@/app/utils/date', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/utils/date')>()),
  getTodayIso: () => '2026-12-05',
}));

const model = {
  departure: '13h00',
  location: 'Club Blanmont',
  address: 'Place de Féchère',
  distances: '60-90',
  group: 'Blanmont',
  remarks: '',
  alternative: '',
};

const preview = {
  success: true,
  message: '2 sorties proposées.',
  referenceCount: 8,
  saturday: model,
  sunday: { ...model, departure: '9h00' },
  rides: [
    { ...model, isoDate: '2027-01-02' },
    { ...model, isoDate: '2027-01-03', departure: '9h00' },
  ],
  skipped: [],
};

describe('PrefillEventsPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts on the next three months, modelled on the two months before the current one', () => {
    render(<PrefillEventsPage />);
    expect(screen.getByRole('form', { name: /périodes du préremplissage/i })).toBeInTheDocument();
    const [from, to, refFrom, refTo] = screen.getAllByLabelText(/^(Du|Au)$/) as HTMLInputElement[];
    expect([from.value, to.value, refFrom.value, refTo.value]).toEqual([
      '2027-01-01',
      '2027-03-31',
      '2026-10-01',
      '2026-11-30',
    ]);
  });

  it('shows the error and writes nothing when the preview is refused', async () => {
    vi.mocked(actions.previewPrefillAction).mockResolvedValue({ success: false, message: 'Période de référence : dates invalides.' });
    render(<PrefillEventsPage />);
    await userEvent.click(screen.getByRole('button', { name: /prévisualiser/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/dates invalides/);
    expect(actions.savePrefillAction).not.toHaveBeenCalled();
  });

  it('previews the proposed rides, lets the admin edit and uncheck, then saves the checked ones', async () => {
    vi.mocked(actions.previewPrefillAction).mockResolvedValue(preview);
    vi.mocked(actions.savePrefillAction).mockResolvedValue({ success: true, message: 'ok', created: 1, skipped: [] });
    render(<PrefillEventsPage />);

    await userEvent.click(screen.getByRole('button', { name: /prévisualiser/i }));
    expect(actions.previewPrefillAction).toHaveBeenCalledWith({
      from: '2027-01-01',
      to: '2027-03-31',
      refFrom: '2026-10-01',
      refTo: '2026-11-30',
    });

    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /ajouter 2 sorties/i })).toBeEnabled();

    // Edit the first ride's remark, uncheck the second one.
    await userEvent.type(within(table).getAllByPlaceholderText('Optionnel')[0], 'Sortie découverte');
    await userEvent.click(within(table).getAllByRole('checkbox')[1]);
    await userEvent.click(screen.getByRole('button', { name: /ajouter 1 sortie$/i }));

    await waitFor(() => expect(actions.savePrefillAction).toHaveBeenCalledTimes(1));
    const saved = vi.mocked(actions.savePrefillAction).mock.calls[0][0];
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ isoDate: '2027-01-02', remarks: 'Sortie découverte', departure: '13h00' });
    expect(saved[0]).not.toHaveProperty('selected');
    expect(await screen.findByRole('status')).toHaveTextContent(/1 sortie.*ajoutée/);
  });
});
