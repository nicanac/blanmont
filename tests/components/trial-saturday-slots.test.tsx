// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import TrialRideForm from '@/app/rejoindre/TrialRideForm';
import { trialSaturdays } from '@/app/lib/trial-saturdays';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const times = { saturdayDeparture: '13h00', saturdayMeeting: '12h45', sundayDeparture: '9h00' };

describe('TrialRideForm Saturday slots', () => {
  const saturdays = trialSaturdays(['2026-12-12', '2026-12-19', '2026-12-26'], {
    wind: { '2026-12-12': { cardinal: 'SO', kmh: 18 } },
    poll: { weekendIsoDate: '2026-12-12', saturdayRiders: 9 },
  });

  it('shows the next Saturdays with departure, wind and riders, and fills the date field', () => {
    render(<TrialRideForm times={times} saturdays={saturdays} />);
    const group = screen.getByRole('group', { name: 'Les prochains samedis' });
    const buttons = group.querySelectorAll('button');
    expect(buttons).toHaveLength(3);
    expect(buttons[0].textContent).toContain('Rendez-vous 12h45 · départ 13h00');
    expect(buttons[0].textContent).toContain('Vent SO 18');
    expect(buttons[0].textContent).toContain('9 cyclistes annoncés');
    expect(buttons[1].textContent).not.toContain('Vent');

    const date = screen.getByLabelText(/Date envisagée/) as HTMLInputElement;
    fireEvent.click(buttons[1]);
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true');
    expect(date.value).toBe('2026-12-19');
    // A second press clears the choice.
    fireEvent.click(buttons[1]);
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'false');
    expect(date.value).toBe('');
  });

  it('shows no slot row without Saturdays', () => {
    render(<TrialRideForm times={times} />);
    expect(screen.queryByRole('group', { name: 'Les prochains samedis' })).toBeNull();
  });
});
