/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { submitTraceReview, toast } = vi.hoisted(() => ({
  submitTraceReview: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/app/actions/traces', () => ({ submitTraceReview }));
vi.mock('sonner', () => ({ toast }));

import { TraceReviewForm } from '@/app/components/traces/TraceReviewForm';

/** PeekRating maps pointer positions through getBoundingClientRect (no width in jsdom): pick with the keyboard. */
function pickStar(n: number, label: string): void {
  const el = screen.getByRole('radio', { name: `${n} sur 5, ${label}` });
  el.focus();
  fireEvent.keyDown(el, { key: 'Enter' });
}

const toggle = (name: string) => screen.getByRole('button', { name });

describe('TraceReviewForm quick questions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    submitTraceReview.mockResolvedValue({ ok: true, updated: false });
  });

  it('shows three optional questions, none answered, and does not block publishing', async () => {
    const user = userEvent.setup();
    render(<TraceReviewForm traceId="t1" existing={null} />);

    expect(screen.getByText(/facultatif/i)).toBeTruthy();
    expect(screen.getAllByRole('group')).toHaveLength(3);
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);

    pickStar(5, 'À refaire');
    await user.type(screen.getByLabelText('Votre avis'), 'Belle boucle');
    expect((screen.getByRole('button', { name: 'Publier mon avis' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('toggles a choice on and a second tap clears it', async () => {
    const user = userEvent.setup();
    render(<TraceReviewForm traceId="t1" existing={null} />);
    pickStar(4, 'Très bon');

    await user.click(toggle('Lisse'));
    expect(toggle('Lisse').getAttribute('aria-pressed')).toBe('true');
    await user.click(toggle('Correct'));
    expect(toggle('Lisse').getAttribute('aria-pressed')).toBe('false');
    expect(toggle('Correct').getAttribute('aria-pressed')).toBe('true');
    await user.click(toggle('Correct'));
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
  });

  it('posts the chosen answers with the review', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<TraceReviewForm traceId="t1" existing={null} onSaved={onSaved} />);
    pickStar(4, 'Très bon');
    await user.type(screen.getByLabelText('Votre avis'), 'Belle boucle');
    await user.click(toggle('Dense'));
    await user.click(toggle('Plus dur'));
    await user.click(screen.getByRole('button', { name: 'Publier mon avis' }));

    await waitFor(() => expect(submitTraceReview).toHaveBeenCalled());
    const sent = submitTraceReview.mock.calls[0][0] as FormData;
    expect(sent.get('q_traffic')).toBe('dense');
    expect(sent.get('q_effort')).toBe('dur');
    expect(sent.has('q_surface')).toBe(false);
    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith({
        rating: 4,
        comment: 'Belle boucle',
        answers: { traffic: 'dense', effort: 'dur' },
      })
    );
  });

  it('starts from the answers of an existing review', () => {
    render(
      <TraceReviewForm
        traceId="t1"
        existing={{
          id: 'f1',
          traceId: 't1',
          rating: 5,
          comment: 'Top',
          answers: { surface: 'abime', traffic: 'nope' },
        }}
      />
    );
    expect(toggle('Abîmé').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(1);
  });
});
