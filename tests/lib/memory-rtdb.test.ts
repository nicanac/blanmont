import { describe, expect, it } from 'vitest';
import { ServerValue } from 'firebase-admin/database';
import { createMemoryRtdb } from '@/app/lib/firebase/memory-rtdb';

/** Same answers as the real database for what the back office asks of it: the practice runs the real code on it. */

const people = { a: { name: 'Anne', rides: 3 }, b: { name: 'Bob', rides: 12 }, c: { name: 'Chloé' } };
const keysOf = (snap: { forEach: (cb: (c: { key: string }) => unknown) => boolean }): string[] => {
  const keys: string[] = [];
  snap.forEach((c) => void keys.push(c.key));
  return keys;
};

describe('the in-memory database', () => {
  it('answers null for what is absent, and gives copies', async () => {
    const db = createMemoryRtdb({ people });
    const none = await db.ref('people/z').once('value');
    expect([none.exists(), none.val(), none.key]).toEqual([false, null, 'z']);
    const anne = (await db.ref('people/a').get()).val() as { name: string };
    anne.name = 'changed';
    expect(db.read('people/a/name')).toBe('Anne');
  });

  it('drops null, empty objects and emptied parents', async () => {
    const db = createMemoryRtdb({});
    await db.ref('x').set({ a: null, b: {}, c: 1 });
    expect(db.read('x')).toEqual({ c: 1 });
    await db.ref('x/c').remove();
    expect((await db.ref('x').once()).exists()).toBe(false);
  });

  it('updates several paths at once and leaves the others alone', async () => {
    const db = createMemoryRtdb({ people });
    await db.ref('people').update({ 'a/rides': 4, b: null });
    expect(db.read('people')).toEqual({ a: { name: 'Anne', rides: 4 }, c: { name: 'Chloé' } });
  });

  it('understands the server values', async () => {
    const db = createMemoryRtdb({ n: 4 });
    await db.ref().update({ n: ServerValue.increment(2), fresh: ServerValue.increment(1), at: ServerValue.TIMESTAMP });
    expect(db.read('n')).toBe(6);
    expect(db.read('fresh')).toBe(1);
    expect(Math.abs(Number(db.read('at')) - Date.now())).toBeLessThan(5000);
  });

  it('gives back a list with holes for numbered keys, as the real one does', async () => {
    const db = createMemoryRtdb({ list: { 0: 'a', 2: 'c' }, sparse: { 10: 'x' } });
    expect((await db.ref('list').get()).val()).toEqual(['a', undefined, 'c'].map((v) => v ?? null));
    expect((await db.ref('sparse').get()).val()).toEqual({ 10: 'x' });
  });

  it('sorts, filters and limits', async () => {
    const db = createMemoryRtdb({ people });
    const by = db.ref('people').orderByChild('rides');
    // Absent first, then numbers in order.
    expect(keysOf(await by.get())).toEqual(['c', 'a', 'b']);
    expect(keysOf(await by.limitToLast(2).get())).toEqual(['a', 'b']);
    expect(keysOf(await by.startAt(3).endBefore(12).get())).toEqual(['a']);
    expect((await by.equalTo(12).once('value')).val()).toEqual({ b: people.b });
    expect((await by.equalTo('12').once('value')).exists()).toBe(false);
    expect(keysOf(await db.ref('people').orderByKey().startAfter('a').limitToFirst(1).get())).toEqual(['b']);
  });

  it('pushes in order, and a push can be awaited or only used for its key', async () => {
    const db = createMemoryRtdb({});
    const keys = await Promise.all([1, 2, 3].map(async (n) => (await db.ref('log').push({ n })).key));
    expect([...keys].sort()).toEqual(keys);
    const { key } = db.ref('log').push();
    expect(db.read(`log/${key}`)).toBeUndefined();
    expect(keysOf(await db.ref('log').get())).toHaveLength(3);
  });

  it('runs a transaction, or leaves everything when it gives up', async () => {
    const db = createMemoryRtdb({ counters: { ref: 1 } });
    const next = await db.ref('counters/ref').transaction((n) => Number(n) + 1);
    expect([next.committed, next.snapshot.val()]).toEqual([true, 2]);
    expect((await db.ref('counters/ref').transaction(() => undefined)).committed).toBe(false);
    expect(db.read('counters/ref')).toBe(2);
  });

  it('counts its changes, for whoever watches it', async () => {
    const db = createMemoryRtdb({ people });
    const before = db.version();
    await db.ref('people').get();
    expect(db.version()).toBe(before);
    await db.ref('people/a/rides').set(9);
    expect(db.version()).toBeGreaterThan(before);
  });
});
