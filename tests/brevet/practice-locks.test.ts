import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPractising, PracticeActionError, setPractice, viaPractice } from '@/app/lib/brevet/gate';
import { isPracticePath } from '@/app/lib/brevet/paths';
import { practiceActions } from '@/app/lib/brevet/practice-actions';
import { readLink, requestAllowed } from '@/app/lib/brevet/practice';
import { buildWorld } from '@/app/lib/brevet/world';

/**
 * Nothing a learner does may reach the club. The screens are the real ones, so every server action they can call must
 * go through the practice (gate.ts), and every request through its fetch lock (practice.ts).
 */

const root = path.resolve(__dirname, '../..');
const ORIGIN = 'https://club.example';

afterEach(() => setPractice(null));

describe('viaPractice', () => {
  it('calls the real action, unchanged, on every normal page', async () => {
    const real = vi.fn(async (a: number, b: number) => a + b);
    expect(await viaPractice('add', () => real)(2, 3)).toBe(5);
    expect(real).toHaveBeenCalledWith(2, 3);
  });

  it('calls the practice version during the practice, and never the real one', async () => {
    const real = vi.fn(async () => 'real');
    const act = viaPractice('act', () => real);
    setPractice({ act: async () => 'practice' });
    expect(isPractising()).toBe(true);
    expect(await act()).toBe('practice');
    await expect(viaPractice('other', () => real)()).rejects.toBeInstanceOf(PracticeActionError);
    expect(real).not.toHaveBeenCalled();
  });
});

describe('server actions of the practice screens', () => {
  const resolve = (from: string, spec: string): string | null => {
    const base = spec.startsWith('@/') ? path.join(root, spec.slice(2)) : spec.startsWith('.') ? path.resolve(path.dirname(from), spec) : null;
    if (!base) return null;
    return [`${base}.tsx`, `${base}.ts`, path.join(base, 'index.ts'), path.join(base, 'index.tsx'), base].find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;
  };
  const IMPORT = /import\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  const isServer = (code: string): boolean => /^(?:\s|\/\*[\s\S]*?\*\/|\/\/.*\n)*['"]use server['"]/.test(code);

  /** Every module the practice loads in the browser, and the server actions each one imports. */
  const seen = new Map<string, string>();
  const actions: { file: string; name: string; local: string }[] = [];
  const walk = (file: string): void => {
    if (seen.has(file) || !/\.tsx?$/.test(file)) return;
    const code = fs.readFileSync(file, 'utf8');
    seen.set(file, code);
    for (const [, type, what, from, lazy] of code.matchAll(IMPORT)) {
      if (type) continue;
      const target = resolve(file, from ?? lazy);
      if (!target) continue;
      if (/\.tsx?$/.test(target) && isServer(fs.readFileSync(target, 'utf8'))) {
        for (const part of (what ?? '').replace(/[{}]/g, '').split(',').map((p) => p.trim())) {
          if (!part || part.startsWith('type ')) continue;
          const [name, local = name] = part.split(/\s+as\s+/);
          actions.push({ file, name, local });
        }
        continue;
      }
      walk(target);
    }
  };
  walk(path.join(root, 'app/components/brevet/PracticeRun.tsx'));

  it('are found', () => {
    expect(seen.size).toBeGreaterThan(100);
    expect(actions.length).toBeGreaterThan(15);
  });

  it('are all called through viaPractice', () => {
    const bare = actions.filter(({ file, name, local }) => {
      const code = seen.get(file)!;
      const uses = code.match(new RegExp(`(?<![\\w.'])${local}(?![\\w'])`, 'g'))?.length ?? 0;
      // Once in the import, once in the wrapper.
      return !code.includes(`viaPractice('${name}', () => ${local})`) || uses !== 2;
    });
    expect(bare.map((a) => `${path.relative(root, a.file)}: ${a.name}`)).toEqual([]);
  });

  it('all have a practice version', () => {
    const world = buildWorld('2027-01-02', null);
    const known = [
      ...Object.keys(practiceActions({ read: () => world, update: () => {} })),
      // <PushSettings> is not drawn during the practice: the notifications of this device are real.
      'getPushTopicsAction',
      'savePushSubscriptionAction',
      'removePushSubscriptionAction',
    ];
    expect([...new Set(actions.map((a) => a.name))].filter((name) => !known.includes(name))).toEqual([]);
  });
});

describe('the fetch lock', () => {
  const ask = (method: string, to: string, headers: HeadersInit = {}): boolean => requestAllowed(method, new URL(to, ORIGIN), ORIGIN, new Headers(headers));

  it('lets reads, the progress and the bug report through', () => {
    expect(ask('GET', '/api/traces/x/map-image')).toBe(true);
    expect(ask('PUT', '/api/brevet/progress')).toBe(true);
    expect(ask('POST', '/api/feedback')).toBe(true);
    expect(ask('GET', 'https://meteo.example/forecast')).toBe(true);
  });

  it('stops writes and unknown server actions', () => {
    expect(ask('POST', '/api/upload')).toBe(false);
    expect(ask('DELETE', '/api/traces/x')).toBe(false);
    expect(ask('POST', 'https://ailleurs.example/x')).toBe(false);
    expect(ask('POST', '/brevet/pass', { 'next-action': 'abc' })).toBe(false);
  });
});

describe('links of the practice', () => {
  const read = (href: string, download = false): unknown => readLink(href, ORIGIN, download);

  it('open the practice screen instead of the real page', () => {
    expect(read('/traces/brevet-x?avis=1#avis')).toEqual({ kind: 'screen', to: '/traces/brevet-x?avis=1#avis' });
  });

  it('tell what would leave the site instead of leaving', () => {
    expect(read('tel:112')).toMatchObject({ kind: 'message', what: '112' });
    expect(read('https://www.komoot.com/tour/1')).toMatchObject({ kind: 'site', what: 'komoot.com' });
    expect(read('/api/traces/x/gpx')).toMatchObject({ kind: 'download', what: 'parcours.gpx' });
  });
});

describe('practice paths', () => {
  it('are the missions, the exam and the free ride, not the pages about them', () => {
    for (const p of ['/brevet/pass', '/brevet/epreuve', '/brevet/libre', '/brevet/pass/']) expect(isPracticePath(p), p).toBe(true);
    for (const p of ['/brevet', '/brevet/', '/brevet/revision', '/brevet/certificat', '/profile', null, undefined]) expect(isPracticePath(p), String(p)).toBe(false);
  });
});
