import { describe, expect, it } from 'vitest';
import { getNextScheduledRide } from '@/app/lib/next-ride';
import { MISSIONS } from '@/app/lib/brevet/missions';
import { practicePolyline, TRACE_PREFIX } from '@/app/lib/brevet/loops';
import { practiceActions } from '@/app/lib/brevet/practice-actions';
import { buildWorld, eventOf, ME, myAnswer, nextRideId, personOf, pollSaturday, todayRideId, withDepartureToday, type World } from '@/app/lib/brevet/world';

/** The practice club is built around the day of the learner: it must hold every day of the year, new year included. */
const DAYS = Array.from({ length: 800 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10));

describe('the practice club', () => {
  it('has a next ride, a past ride and an open poll on every day', () => {
    for (const day of DAYS) {
      const w = buildWorld(day, 'Julie Renard');
      expect(new Date(`${w.saturday}T12:00:00Z`).getUTCDay(), day).toBe(6);
      expect(w.saturday >= day, day).toBe(true);
      expect(pollSaturday(day), day).toBe(w.saturday);
      expect(eventOf(w, nextRideId(w)), day).toBeDefined();
      const last = eventOf(w, w.lastRideId);
      expect(last && last.isoDate < day, `${day}: last ride ${last?.isoDate}`).toBe(true);
      expect(w.attendance[w.lastRideId], day).toContain(w.me.id);
      expect(new Set(w.events.map((e) => e.id)).size, day).toBe(w.events.length);
      expect(getNextScheduledRide(w.events, new Date(`${day}T07:00:00Z`)), day).toBeTruthy();
      const staged = withDepartureToday(w);
      expect(eventOf(staged, todayRideId(staged)), day).toBeDefined();
      for (const m of MISSIONS) expect(() => m.stage?.(w), `${day} ${m.id}`).not.toThrow();
    }
  });

  it('is entirely invented, and says who the learner is', () => {
    const w = buildWorld('2027-01-02', null);
    expect(w.me.id).toBe(ME);
    expect(w.me.name).not.toBe('');
    expect(w.people.every((p) => p.id.startsWith('brevet-'))).toBe(true);
    expect(w.traces.every((t) => t.id.startsWith(TRACE_PREFIX) && practicePolyline(t.id))).toBe(true);
    expect(practicePolyline('trace_real')).toBeNull();
  });
});

describe('the practice actions', () => {
  const club = (): { world: () => World; act: ReturnType<typeof practiceActions> } => {
    let world = buildWorld('2027-01-02', 'Julie Renard');
    return { world: () => world, act: practiceActions({ read: () => world, update: (change) => (world = change(world)) }) };
  };

  it('keep one answer to the poll, as the real one', async () => {
    const { world, act } = club();
    const payload = { pollId: world().poll.id, slots: [world().poll.slots?.[0] ?? 'saturday'], groupChoice: 'Groupe B', groupVariant: '-' };
    await act.submitWeekendPollResponseAction(payload);
    await act.submitWeekendPollResponseAction({ ...payload, comment: 'En retard' });
    expect(world().responses.filter((r) => r.memberId === ME)).toHaveLength(1);
    expect(myAnswer(world())).toMatchObject({ groupVariant: '-', comment: 'En retard' });
    await act.deleteWeekendPollResponseAction();
    expect(myAnswer(world())).toBeUndefined();
  });

  it('refuse what the real ones refuse', async () => {
    const { world, act } = club();
    expect(await act.updateMemberEmergencyAction({ phone: 'abc' })).toMatchObject({ success: false });
    const form = new FormData();
    form.set('traceId', world().traces[0].id);
    form.set('rating', '6');
    form.set('comment', 'Bien');
    expect(await act.submitTraceReview(form)).toMatchObject({ ok: false });
    const message = new FormData();
    message.set('recipientId', 'inconnu');
    message.set('text', 'Bonjour');
    expect(await act.sendMessageAction(message)).toMatchObject({ ok: false });
  });

  it('send a message to an invented member', async () => {
    const { world, act } = club();
    const to = world().people.find((p) => p.id !== ME)!;
    const form = new FormData();
    form.set('recipientId', to.id);
    form.set('text', ' Bonjour ');
    expect(await act.sendMessageAction(form)).toMatchObject({ ok: true, message: { text: 'Bonjour', senderId: ME } });
    expect(world().threads[to.id].at(-1)?.text).toBe('Bonjour');
    expect(personOf(world(), to.id)?.name).toBe(to.name);
  });
});
