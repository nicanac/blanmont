/**
 * @vitest-environment jsdom
 *
 * Creating a poll for a weekend that already has an open one closes it: the form says so first.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as actions from '@/app/actions';
import NewWeekendPollPage from '@/app/admin/sondages/new/page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/admin/sondages/new',
  useSearchParams: () => new URLSearchParams('date=2026-04-18'),
}));
vi.mock('@/app/actions', () => ({
  createWeekendPollAction: vi.fn(),
  getPollsReplacedAction: vi.fn(),
  getSaturdaySortieInfoAction: vi.fn(),
}));

const submit = (): void => {
  fireEvent.submit(document.querySelector('form')!);
};

describe('a new weekend poll', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(actions.getSaturdaySortieInfoAction).mockResolvedValue({ found: false } as never);
    vi.mocked(actions.createWeekendPollAction).mockResolvedValue({ success: true, id: 'p' });
  });

  it('warns about the open poll of that weekend, and creates nothing when the officer backs out', async () => {
    vi.mocked(actions.getPollsReplacedAction).mockResolvedValue([{ id: 'old', title: 'Ouvert', answers: 4 }]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<NewWeekendPollPage />);
    expect(await screen.findByText(/déjà ouvert pour ce week-end \(4 réponses déjà reçues\)/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'modifiez plutôt le sondage ouvert' }).getAttribute('href')).toBe('/admin/sondages/old');

    submit();
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(actions.createWeekendPollAction).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    submit();
    await waitFor(() => expect(actions.createWeekendPollAction).toHaveBeenCalledOnce());
  });

  it('asks nothing when the weekend has no open poll', async () => {
    vi.mocked(actions.getPollsReplacedAction).mockResolvedValue([]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<NewWeekendPollPage />);
    submit();
    await waitFor(() => expect(actions.createWeekendPollAction).toHaveBeenCalledOnce());
    expect(confirm).not.toHaveBeenCalled();
  });
});
