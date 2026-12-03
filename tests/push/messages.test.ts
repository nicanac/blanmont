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
