import { describe, expect, it } from 'vitest';
import { pollMessage, traceMessage } from '@/app/lib/push/messages';

describe('push messages', () => {
  it('uses the poll title as the body and opens /sondage', () => {
    expect(pollMessage({ title: 'Sortie Gravel', weekendIsoDate: '2026-12-05' })).toEqual({
      title: 'Nouveau sondage',
      body: 'Sortie Gravel',
      url: '/sondage',
    });
  });

  it('rewrites a machine title as the site does', () => {
    expect(pollMessage({ title: 'Sortie du Weekend - 2026-12-26 (Blanmont)', weekendIsoDate: '2026-12-26' }).body).toBe(
      'Sortie du week-end · 26 décembre (Blanmont)'
    );
  });

  it('falls back to the weekend date when the poll has no title', () => {
    expect(pollMessage({ title: '', weekendIsoDate: '2026-12-05' }).body).toBe('Qui roule ce week-end du 5 décembre ? Répondez en une minute.');
    expect(pollMessage({ title: '', weekendIsoDate: 'nope' }).body).toBe('Qui roule ce week-end ? Répondez en une minute.');
  });

  it('prints distance and climb of a trace and links its sheet', () => {
    expect(traceMessage({ id: 'trace_1', name: 'Boucle Sud', distance: 91.6, elevation: 804.2 })).toEqual({
      title: 'Nouvelle trace',
      body: 'Boucle Sud · 92 km · 804 m D+',
      url: '/traces/trace_1',
    });
    expect(traceMessage({ id: 'trace_2', name: 'Sans chiffres' }).body).toBe('Sans chiffres');
  });
});

describe('rideReviewMessage', () => {
  it('names the ride’s weekday and opens the review form of its only trace', async () => {
    const { rideReviewMessage } = await import('@/app/lib/push/messages');
    expect(rideReviewMessage({ isoDate: '2026-12-05', traces: [{ traceId: 't1', name: 'Boucle de la Hesbaye' }] })).toEqual({
      title: 'Comment était le parcours de samedi ?',
      body: 'Notez « Boucle de la Hesbaye » en deux minutes : revêtement, circulation, côtes à connaître.',
      url: '/traces/t1#feedback-form',
    });
  });

  it('opens the home page when several traces are left to review', async () => {
    const { rideReviewMessage } = await import('@/app/lib/push/messages');
    const message = rideReviewMessage({
      isoDate: '2026-12-09',
      traces: [
        { traceId: 't1', name: 'GR1' },
        { traceId: 't2', name: 'GR2' },
      ],
    });
    expect(message.title).toBe('Comment était le parcours de mercredi ?');
    expect(message.url).toBe('/');
    expect(message.body).toContain('le parcours que vous avez suivi');
  });
});
