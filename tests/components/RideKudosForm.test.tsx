/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { submitRideKudosAction, toast } = vi.hoisted(() => ({
  submitRideKudosAction: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('@/app/actions/ride-kudos', () => ({ submitRideKudosAction }));
vi.mock('sonner', () => ({ toast }));

import { RideKudosForm } from '@/app/components/ride-kudos/RideKudosForm';
import { GroupLabelsProvider } from '@/app/context/GroupLabelsContext';
import { DEFAULT_GROUP_SETTINGS } from '@/app/constants/groups';
import type { RideKudosBallot } from '@/app/lib/ride-kudos';

const riders = [
  { memberId: 'm-bob', name: 'Bob', group: 'B' },
  { memberId: 'm-eloise', name: 'Éloïse', group: 'A' },
];

describe('RideKudosForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('needs a rider before voting', async () => {
    render(<RideKudosForm eventId="e1" ballot={{ riders, mine: null }} />);
    expect(screen.getByRole('button', { name: 'Voter' })).toBeDisabled();
    await userEvent.setup().click(screen.getByRole('radio', { name: /Bob/ }));
    expect(screen.getByRole('button', { name: 'Voter' })).toBeEnabled();
  });

  it('allows three reasons at most', async () => {
    const user = userEvent.setup();
    render(<RideKudosForm eventId="e1" ballot={{ riders, mine: null }} />);
    for (const name of ['Super équipier', 'A pris les relais', 'Bonne humeur']) {
      await user.click(screen.getByRole('checkbox', { name }));
    }
    expect(screen.getByRole('checkbox', { name: 'A tenu l’allure' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Bonne humeur' }));
    expect(screen.getByRole('checkbox', { name: 'A tenu l’allure' })).toBeEnabled();
  });

  it('names each rider’s group as the rest of the site does, not by its code', () => {
    render(
      <GroupLabelsProvider
        initialSettings={{
          groups: DEFAULT_GROUP_SETTINGS.groups.map((g) =>
            g.code === 'B' ? { ...g, label: 'GR2' } : g
          ),
        }}
      >
        <RideKudosForm eventId="e1" ballot={{ riders, mine: null }} />
      </GroupLabelsProvider>
    );
    expect(screen.getByRole('radio', { name: 'Bob GR2' })).toBeInTheDocument();
  });

  it('starts from the member’s vote and replaces it', async () => {
    const user = userEvent.setup();
    const ballot: RideKudosBallot = {
      riders,
      mine: { nomineeId: 'm-bob', reasons: ['entraide'], note: 'Merci' },
    };
    const view = { open: true, ballot, result: null };
    submitRideKudosAction.mockResolvedValue({ ok: true, updated: true, view });
    const onSaved = vi.fn();
    render(<RideKudosForm eventId="e1" ballot={ballot} onSaved={onSaved} />);

    expect(screen.getByRole('radio', { name: /Bob/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'A aidé un coureur' })).toBeChecked();
    expect(screen.getByRole('textbox', { name: /Un petit mot/ })).toHaveValue('Merci');

    await user.click(screen.getByRole('radio', { name: /Éloïse/ }));
    await user.click(screen.getByRole('button', { name: 'Changer mon vote' }));

    await waitFor(() =>
      expect(submitRideKudosAction).toHaveBeenCalledWith({
        eventId: 'e1',
        nomineeId: 'm-eloise',
        reasons: ['entraide'],
        note: 'Merci',
      })
    );
    expect(onSaved).toHaveBeenCalledWith(view);
    expect(toast.success).toHaveBeenCalledWith('Votre vote est mis à jour.');
  });

  it('shows the refusal from the server', async () => {
    const user = userEvent.setup();
    submitRideKudosAction.mockResolvedValue({ ok: false, message: 'Le vote de cette sortie est clos.' });
    render(<RideKudosForm eventId="e1" ballot={{ riders, mine: null }} />);
    await user.click(screen.getByRole('radio', { name: /Bob/ }));
    await user.click(screen.getByRole('button', { name: 'Voter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Le vote de cette sortie est clos.');
  });

  it('filters a long list of riders by name, accents ignored', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 9 }, (_, i) => ({ memberId: `m${i}`, name: `Coureur ${i}`, group: '' }));
    render(<RideKudosForm eventId="e1" ballot={{ riders: [...many, riders[1]], mine: null }} />);
    await user.type(screen.getByRole('searchbox', { name: 'Chercher un coureur' }), 'eloise');
    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(screen.getByRole('radio', { name: /Éloïse/ })).toBeInTheDocument();
  });
});
