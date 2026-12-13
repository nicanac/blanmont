/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RideReviewRequest } from '@/app/lib/ride-review';

const { submitTraceReview, skipRideReviewAction, submitRideKudosAction, toast } = vi.hoisted(() => ({
  submitTraceReview: vi.fn(),
  skipRideReviewAction: vi.fn(),
  submitRideKudosAction: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/app/actions/traces', () => ({ submitTraceReview }));
vi.mock('@/app/actions/ride-review', () => ({ skipRideReviewAction }));
vi.mock('@/app/actions/ride-kudos', () => ({ submitRideKudosAction }));
vi.mock('sonner', () => ({ toast }));
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import RideReviewStrip from '@/app/components/home/RideReviewStrip';

const oneTrace: RideReviewRequest[] = [
  {
    eventId: 'e-sat',
    isoDate: '2026-12-05',
    location: 'Blanmont',
    traces: [{ traceId: 't1', name: 'Boucle de la Hesbaye', distanceKm: 96.4, elevationM: 1240, existing: null }],
  },
];

const twoTraces: RideReviewRequest[] = [
  {
    eventId: 'e-sat',
    isoDate: '2026-12-05',
    location: 'Blanmont',
    traces: [
      { traceId: 't1', name: 'Boucle de la Hesbaye', label: 'GR1', distanceKm: 96, existing: null },
      { traceId: 't2', name: 'Vallée de la Dyle', label: 'GR2', existing: null },
    ],
  },
];

const star = (n: number, label: string) => screen.getByRole('radio', { name: `${n} sur 5, ${label}` });

/**
 * Picks a star with the keyboard (Enter on the star). PeekRating maps pointer positions through
 * getBoundingClientRect, which has no width in jsdom, so a click would not commit a rating here.
 */
function pickStar(n: number, label: string): void {
  const el = star(n, label);
  el.focus();
  fireEvent.keyDown(el, { key: 'Enter' });
}

/** Picks a star, writes a comment and publishes. */
async function review(user: ReturnType<typeof userEvent.setup>, comment: string): Promise<void> {
  pickStar(4, 'Très bon');
  await user.type(screen.getByRole('textbox', { name: /votre avis/i }), comment);
  await user.click(screen.getByRole('button', { name: 'Publier mon avis' }));
}

describe('RideReviewStrip (home, post-ride review)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    skipRideReviewAction.mockResolvedValue(undefined);
    submitTraceReview.mockResolvedValue({ ok: true });
  });

  it('renders nothing without request', () => {
    const { container } = render(<RideReviewStrip requests={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('asks about the ride day and the trace, with its figures', () => {
    render(<RideReviewStrip requests={oneTrace} />);
    expect(screen.getByText(/Votre avis · sortie du samedi 5 décembre/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Comment était Boucle de la Hesbaye \?/ })).toBeInTheDocument();
    expect(screen.getByText(/96 km/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Boucle de la Hesbaye' })).toHaveAttribute('href', '/traces/t1');
    expect(screen.getByRole('link', { name: /Voir la fiche du parcours/ })).toHaveAttribute('href', '/traces/t1');
  });

  it('shows no counter for a single trace', () => {
    render(<RideReviewStrip requests={oneTrace} />);
    expect(screen.queryByText('1/1')).not.toBeInTheDocument();
  });

  it('offers the five stars with their meaning', () => {
    render(<RideReviewStrip requests={oneTrace} />);
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    expect(star(1, 'À éviter')).toBeInTheDocument();
    expect(star(5, 'À refaire')).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });

  it('reveals the comment and the publish button only once a star is picked', () => {
    render(<RideReviewStrip requests={oneTrace} />);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publier mon avis' })).not.toBeInTheDocument();

    pickStar(3, 'Bon');

    expect(screen.getByRole('textbox', { name: /votre avis/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publier mon avis' })).toBeDisabled(); // comment still empty
  });

  it('enables publishing once the comment is written and posts the review of that trace', async () => {
    const user = userEvent.setup();
    render(<RideReviewStrip requests={oneTrace} />);
    await review(user, 'Belle route, peu de trafic.');

    await waitFor(() => expect(submitTraceReview).toHaveBeenCalledTimes(1));
    const fd = submitTraceReview.mock.calls[0][0] as FormData;
    expect(fd.get('traceId')).toBe('t1');
    expect(fd.get('rating')).toBe('4');
    expect(fd.get('comment')).toBe('Belle route, peu de trafic.');
  });

  it('thanks the member after the last trace and removes the form', async () => {
    const user = userEvent.setup();
    render(<RideReviewStrip requests={oneTrace} />);
    await review(user, 'Top.');

    expect(await screen.findByText('Merci, c’est noté.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pas cette fois' })).not.toBeInTheDocument();
  });

  it('keeps the form and shows the error when the review is refused', async () => {
    submitTraceReview.mockResolvedValue({ ok: false, message: 'Connectez-vous pour noter.' });
    const user = userEvent.setup();
    render(<RideReviewStrip requests={oneTrace} />);
    await review(user, 'Top.');

    expect(await screen.findByRole('alert')).toHaveTextContent('Connectez-vous pour noter.');
    expect(screen.queryByText('Merci, c’est noté.')).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();
  });

  it('"Pas cette fois" passes the question on the server and hides the strip', async () => {
    const user = userEvent.setup();
    const { container } = render(<RideReviewStrip requests={oneTrace} />);
    await user.click(screen.getByRole('button', { name: 'Pas cette fois' }));

    expect(skipRideReviewAction).toHaveBeenCalledWith('trace:e-sat:t1');
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('keeps the lead (rider of the day) above the question and after the last one is passed', async () => {
    const user = userEvent.setup();
    render(<RideReviewStrip requests={oneTrace} lead={<p>Coureur du jour : Sébastien</p>} />);
    expect(screen.getByText('Coureur du jour : Sébastien')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pas cette fois' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Pas cette fois' })).not.toBeInTheDocument()
    );
    expect(screen.getByText('Coureur du jour : Sébastien')).toBeInTheDocument();
  });

  it('"Pas cette fois" passes one question at a time, each remembered on the server', async () => {
    const user = userEvent.setup();
    const { container } = render(<RideReviewStrip requests={twoTraces} />);
    await user.click(screen.getByRole('button', { name: 'Pas cette fois' }));

    expect(skipRideReviewAction).toHaveBeenLastCalledWith('trace:e-sat:t1');
    expect(await screen.findByRole('heading', { name: /Vallée de la Dyle/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pas cette fois' }));
    expect(skipRideReviewAction).toHaveBeenCalledTimes(2);
    expect(skipRideReviewAction).toHaveBeenLastCalledWith('trace:e-sat:t2');
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  describe('several traces', () => {
    it('shows the first trace with its label and the 1/2 counter', () => {
      render(<RideReviewStrip requests={twoTraces} />);
      expect(screen.getByText('1/2')).toBeInTheDocument();
      expect(screen.getByLabelText('Étape 1 sur 2')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Boucle de la Hesbaye/ })).toBeInTheDocument();
      expect(screen.getByText(/GR1 · 96 km/)).toBeInTheDocument();
    });

    it('moves to the next trace after a review, with a fresh form, then thanks', async () => {
      const user = userEvent.setup();
      render(<RideReviewStrip requests={twoTraces} />);
      await review(user, 'Très bien.');

      expect(await screen.findByRole('heading', { name: /Vallée de la Dyle/ })).toBeInTheDocument();
      expect(screen.getByText('2/2')).toBeInTheDocument();
      // Fresh form: no star picked, no comment field yet.
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
      expect(screen.queryByText('Merci, c’est noté.')).not.toBeInTheDocument();

      await review(user, 'Aussi.');
      expect(await screen.findByText('Merci, c’est noté.')).toBeInTheDocument();
      const traceIds = submitTraceReview.mock.calls.map((c) => (c[0] as FormData).get('traceId'));
      expect(traceIds).toEqual(['t1', 't2']);
    });

    it('goes through several rides, newest first, skipping only the ride refused', async () => {
      const user = userEvent.setup();
      const rides: RideReviewRequest[] = [
        {
          eventId: 'e-sun',
          isoDate: '2026-12-06',
          location: 'Wavre',
          traces: [{ traceId: 't9', name: 'Dimanche tranquille', existing: null }],
        },
        ...oneTrace,
      ];
      render(<RideReviewStrip requests={rides} />);
      expect(screen.getByText(/sortie du dimanche 6 décembre/)).toBeInTheDocument();
      expect(screen.getByText('1/2')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Pas cette fois' }));

      expect(skipRideReviewAction).toHaveBeenCalledWith('trace:e-sun:t9');
      expect(await screen.findByText(/sortie du samedi 5 décembre/)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Boucle de la Hesbaye/ })).toBeInTheDocument();
    });
  });

  it('supports the keyboard on the stars (arrow keys pick a rating)', () => {
    render(<RideReviewStrip requests={oneTrace} />);
    const first = screen.getAllByRole('radio')[0];
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screen.getByRole('textbox', { name: /votre avis/i })).toBeInTheDocument();
  });

  describe('« Coureur du jour » step', () => {
    const ballot = {
      riders: [
        { memberId: 'm-bob', name: 'Bob', group: 'B' },
        { memberId: 'm-zoe', name: 'Zoé', group: 'A' },
      ],
      mine: null,
    };

    it('comes first, before the trace of the ride, then the route review, then thanks', async () => {
      const user = userEvent.setup();
      submitRideKudosAction.mockResolvedValue({ ok: true, updated: false, view: {} });
      render(<RideReviewStrip requests={[{ ...oneTrace[0], kudos: ballot }]} />);
      expect(screen.getByLabelText('Étape 1 sur 2')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Qui a été le coureur du jour ?' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Voir la fiche du parcours/ })).not.toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: /Zoé/ }));
      await user.click(screen.getByRole('checkbox', { name: 'Super équipier' }));
      await user.click(screen.getByRole('button', { name: 'Voter' }));

      await waitFor(() =>
        expect(submitRideKudosAction).toHaveBeenCalledWith({
          eventId: 'e-sat',
          nomineeId: 'm-zoe',
          reasons: ['equipier'],
        })
      );
      expect(
        await screen.findByRole('heading', { name: /Comment était Boucle de la Hesbaye \?/ })
      ).toBeInTheDocument();
      expect(screen.getByText('2/2')).toBeInTheDocument();

      await review(user, 'Belle route.');
      expect(await screen.findByRole('status')).toHaveTextContent(/fiche du parcours/);
    });

    it('passing the vote moves on to the route review, passing the vote alone', async () => {
      const user = userEvent.setup();
      render(<RideReviewStrip requests={[{ ...oneTrace[0], kudos: ballot }]} />);
      await user.click(screen.getByRole('button', { name: 'Pas cette fois' }));

      expect(skipRideReviewAction).toHaveBeenCalledWith('kudos:e-sat');
      expect(
        await screen.findByRole('heading', { name: /Comment était Boucle de la Hesbaye \?/ })
      ).toBeInTheDocument();
    });

    it('asks for the vote alone on a ride without a catalog trace', () => {
      render(<RideReviewStrip requests={[{ ...oneTrace[0], traces: [], kudos: ballot }]} />);
      expect(screen.getByRole('heading', { name: 'Qui a été le coureur du jour ?' })).toBeInTheDocument();
      expect(screen.queryByText('1/1')).not.toBeInTheDocument();
    });
  });
});
