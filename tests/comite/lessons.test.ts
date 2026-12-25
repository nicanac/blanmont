import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canOpenAdminPath, DEFAULT_ADMIN_ACCESS, type MyAdminAccess } from '@/app/constants/admin-sections';
import { navigationGroups } from '@/app/admin/components/admin-nav';
import { MISSIONS } from '@/app/lib/brevet/missions';
import { committeeHref } from '@/app/lib/brevet/paths';
import { textOf, type StepContext } from '@/app/lib/brevet/steps';
import { cardsFor, COMMITTEE_CATALOGUE, committeeCardOf, committeeMissionFor, PETAL_IDS } from '@/app/lib/comite/cards';
import { PETALS, petalOf, placeOf } from '@/app/lib/comite/catalogue';
import { COMMITTEE_HOWTOS, howTosFor } from '@/app/lib/comite/howto';
import type { Club } from '@/app/lib/comite/club';
import { COMMITTEE_MISSIONS } from '@/app/lib/comite/missions';
import { COMMITTEE_OBJECTIVES, objectivesFor } from '@/app/lib/comite/missions/epreuve';
import { committeeStart, sceneOf } from '@/app/lib/comite/start';
import { buildClub } from '@/app/lib/practice-club/club';

/** The committee's lessons follow the back office: a renamed button, a new page or a lost question breaks here. */

const root = path.resolve(__dirname, '../..');
const lessonsDir = path.join(root, 'app/lib/comite');

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['app/lib/brevet', 'app/lib/comite'].includes(path.relative(root, full)) ? [] : sources(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}
const plain = (text: string): string =>
  text.replace(/&apos;|&#39;|&rsquo;|’/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;|[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');
const NOW = new Date();
const club = buildClub({ now: NOW, learner: { id: 'admin-1', name: 'Julie Martin', role: ['Admin'], email: null } });
const site = plain(sources(path.join(root, 'app')).map((f) => fs.readFileSync(f, 'utf8')).join('\n') + JSON.stringify(club));
const labelsOf = (file: string): string[] =>
  [...fs.readFileSync(file, 'utf8').replace(/\$\{[^}]*\}/g, '§').matchAll(/\*\*([^*\n]+)\*\*/g)].map((m) => plain(m[1])).filter((label) => !label.includes('§'));

const access = (role?: string): MyAdminAccess => ({ isAdmin: !role, isOwner: !role, sections: role ? DEFAULT_ADMIN_ACCESS[role] : [] });
const OFFICERS = Object.keys(DEFAULT_ADMIN_ACCESS);

const pagesOf = (dir: string): string[] =>
  fs.readdirSync(path.join(root, 'app', dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pagesOf(`${dir}/${e.name}`) : e.name === 'page.tsx' ? [`/${dir}`] : []));
const PAGES = pagesOf('admin');

describe('labels printed in bold', () => {
  const files = [...fs.readdirSync(path.join(lessonsDir, 'missions')).map((f) => path.join(lessonsDir, 'missions', f)), path.join(lessonsDir, 'howto.ts')];
  /** Words the officer types, printed in bold too. */
  const TYPED = ['12h30'];
  it.each(files.map((f) => [path.basename(f), f]))('%s names only what the back office shows', (_, file) => {
    expect(labelsOf(file).filter((label) => !TYPED.includes(label) && !site.includes(label))).toEqual([]);
  });
  it('are found at all', () => {
    expect(files.flatMap(labelsOf).length).toBeGreaterThan(150);
  });
});

describe('the course', () => {
  it('has a lesson for every card, on its own control of its petal', () => {
    expect(COMMITTEE_MISSIONS.map((m) => m.id)).toEqual(COMMITTEE_CATALOGUE.map((m) => m.id));
    expect(PETALS.map((p) => p.id)).toEqual([...PETAL_IDS]);
    for (const petal of PETALS) {
      const mine = COMMITTEE_CATALOGUE.filter((m) => m.petal === petal.id);
      expect(mine.map((m) => m.control), petal.id).toEqual(mine.map((_, i) => i + 1));
      // Start and end at Blanmont, a village per stage in between.
      expect(petalOf(petal.id).route.controls, petal.id).toHaveLength(mine.length + 2);
    }
    expect(new Set(COMMITTEE_CATALOGUE.map((m) => placeOf(m).name)).size).toBe(COMMITTEE_CATALOGUE.length);
  });

  it('teaches every entry of the back-office menu', () => {
    const taught = COMMITTEE_CATALOGUE.flatMap((m) => m.teaches);
    for (const { href, name } of navigationGroups.flatMap((g) => g.items)) expect(taught, name).toContain(href);
  });

  it('answers for every page of the back office', () => {
    const elsewhere = ['/admin/[...missing]', '/admin/v2', '/admin/parametres', '/admin/sorties-essai'];
    const alone = PAGES.filter((p) => !p.startsWith('/admin/brevet') && !elsewhere.includes(p) && !committeeMissionFor(p));
    expect(alone).toEqual([]);
    expect(committeeMissionFor('/admin/commandes/banque')?.id).toBe('banque');
    expect(committeeMissionFor('/admin/commandes/paiements')?.id).toBe('banque');
    expect(committeeMissionFor('/admin/commandes/')?.id).toBe('commandes');
    expect(committeeMissionFor('/admin/events/x1/edit')?.id).toBe('calendrier');
    expect(committeeMissionFor('/admin')?.id).toBe('tableau-de-bord');
    expect(committeeMissionFor('/admin/brevet')).toBeUndefined();
    expect(committeeMissionFor('/admin/inconnu')).toBeUndefined();
  });

  it('is learnt by doing, with something to keep and to remember', () => {
    for (const m of COMMITTEE_MISSIONS) {
      expect(m.steps.length, m.id).toBeGreaterThanOrEqual(2);
      expect(new Set(m.steps.map((s) => s.id)).size, m.id).toBe(m.steps.length);
      expect(m.steps.filter((s) => s.done).length, m.id).toBeGreaterThanOrEqual(1);
      expect(m.steps.every((s) => s.done || (s.actions?.length ?? 0) > 0), m.id).toBe(true);
      expect(m.keep.length, m.id).toBeGreaterThanOrEqual(2);
      expect(m.keep.length, m.id).toBeLessThanOrEqual(3);
      expect(m.questions.length, m.id).toBeGreaterThanOrEqual(2);
      for (const text of [m.intro, ...m.keep, ...m.questions.flatMap((q) => [q.ask, q.because, ...q.options])]) expect((text.match(/\*\*/g) ?? []).length % 2, text).toBe(0);
    }
  });

  it('does more than it reads', () => {
    const steps = COMMITTEE_MISSIONS.flatMap((m) => m.steps);
    expect(steps.filter((s) => s.done).length / steps.length).toBeGreaterThan(0.75);
  });

  it('starts on a page that its officers may open', () => {
    for (const m of COMMITTEE_MISSIONS) {
      expect(PAGES, m.id).toContain(m.opens);
      for (const role of OFFICERS) {
        const mine = access(role);
        if (canOpenAdminPath(mine, m.opens)) expect(canOpenAdminPath(mine, m.start.split('?')[0]), `${role}: ${m.id}`).toBe(true);
      }
      expect(committeeStart(m.id), m.id).toMatchObject({ course: m.id, path: m.start, opens: m.opens });
    }
    expect(committeeStart('libre')).toEqual({ course: 'libre', path: '/admin', opens: '/admin' });
    expect(committeeStart('epreuve')?.opens).toBe('/admin');
    expect(committeeStart('inconnu')).toBeNull();
  });

  it('asks questions with one right answer, and ids that no other lesson uses', () => {
    const questions = [...MISSIONS, ...COMMITTEE_MISSIONS].flatMap((m) => m.questions);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    for (const q of COMMITTEE_MISSIONS.flatMap((m) => m.questions)) {
      expect(q.id).toMatch(/^[a-z0-9-]{1,60}$/);
      expect(q.options.length, q.id).toBeGreaterThanOrEqual(3);
      expect(q.options[q.answer], q.id).toBeDefined();
      expect(new Set(q.options).size, q.id).toBe(q.options.length);
      expect(q.because, q.id).not.toBe('');
    }
  });

  it('plays its scenes on the invented club', () => {
    const scenes = COMMITTEE_MISSIONS.flatMap((m) => m.steps.filter((s) => s.scene).map((s) => ({ m, s })));
    expect(scenes.length).toBeGreaterThan(0);
    for (const { m, s } of scenes) {
      expect(sceneOf(m.id, s.id)).toBe(s.scene);
      const after = s.scene!.play(structuredClone(club));
      expect(after, s.id).not.toEqual(club);
      expect(Object.keys(after)).toEqual(Object.keys(club));
    }
    expect(sceneOf('membres', 'inconnu')).toBeUndefined();
  });

  /** On an untouched club nothing is done yet: a step that is would stamp itself in front of the officer. */
  it('begins with nothing done', () => {
    for (const m of COMMITTEE_MISSIONS) {
      const world = m.stage ? m.stage(structuredClone(club)) : club;
      const c: StepContext<Club> = { world, mission: world, before: world, path: m.start.split('?')[0], query: new URLSearchParams(m.start.split('?')[1]), left: [], sees: () => false, group: (g) => g, choice: (k) => k };
      const first = m.steps.find((s) => s.done)!;
      expect(first.done!(c), `${m.id} ${first.id}`).toBe(false);
      for (const s of m.steps) expect(textOf(s.text, c), `${m.id} ${s.id}`).not.toMatch(/undefined|null|NaN|\[object/);
    }
  });
});

describe('the exam', () => {
  const c = (world: Club = club): StepContext<Club> => ({ world, mission: world, before: world, path: '/admin', query: new URLSearchParams(), left: [], sees: () => false, group: (g) => g, choice: (k) => k });

  it('can always be shown, and says what, never how', () => {
    expect(new Set(COMMITTEE_OBJECTIVES.map((o) => o.id)).size).toBe(COMMITTEE_OBJECTIVES.length);
    for (const o of COMMITTEE_OBJECTIVES) {
      // The way comes from the lessons: a renamed step there would leave it empty.
      expect(o.actions?.length, o.id).toBeGreaterThan(0);
      expect(textOf(o.text, c()), o.id).not.toContain('**');
      expect(textOf(o.title, c()), o.id).not.toContain('**');
      expect(committeeCardOf(o.review)?.opens, o.id).toBe(o.opens);
    }
  });

  it('begins with nothing reached', () => {
    expect(COMMITTEE_OBJECTIVES.filter((o) => o.done(c())).map((o) => o.id)).toEqual([]);
  });

  it('asks enough of everybody, and only what their rights open', () => {
    expect(objectivesFor(access())).toHaveLength(COMMITTEE_OBJECTIVES.filter((o) => !o.spare).length);
    for (const role of OFFICERS) {
      const mine = objectivesFor(access(role));
      if (DEFAULT_ADMIN_ACCESS[role].length >= 3) expect(mine.length, role).toBeGreaterThanOrEqual(5);
      expect(mine.every((o) => canOpenAdminPath(access(role), o.opens)), role).toBe(true);
    }
    expect(objectivesFor({ isAdmin: false, isOwner: false, sections: ['blog'] }).map((o) => o.id)).toEqual(['article']);
  });
});

describe('« Comment faire… »', () => {
  it('has unique entries that lead to existing pages and to the stage that teaches them', () => {
    expect(new Set(COMMITTEE_HOWTOS.map((h) => h.id)).size).toBe(COMMITTEE_HOWTOS.length);
    for (const h of COMMITTEE_HOWTOS) {
      expect(h.id).toMatch(/^[a-z0-9-]+$/);
      expect(PAGES, h.id).toContain(h.href);
      const card = committeeCardOf(h.mission!);
      expect(card, h.id).toBeDefined();
      expect(committeeMissionFor(h.href)?.id, h.id).toBe(card!.id);
    }
    // At least one short answer per stage.
    expect(new Set(COMMITTEE_HOWTOS.map((h) => h.mission)).size).toBe(COMMITTEE_CATALOGUE.length);
  });

  it('answers only about the pages of the officer', () => {
    expect(howTosFor(access())).toHaveLength(COMMITTEE_HOWTOS.length);
    const treasurer = howTosFor(access('Trésorier'));
    expect(treasurer.map((h) => h.id)).toEqual(expect.arrayContaining(['payer-especes', 'virement-orphelin']));
    expect(treasurer.map((h) => h.id)).not.toContain('donner-droits');
  });
});

describe('the stages of an officer', () => {
  it('are the pages of their real back office', () => {
    expect(cardsFor(access())).toHaveLength(COMMITTEE_CATALOGUE.length);
    const ids = cardsFor(access('Trésorier')).map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining(['tableau-de-bord', 'boutique', 'commandes', 'banque']));
    expect(ids).not.toContain('acces');
    expect(cardsFor({ isAdmin: false, isOwner: false, sections: [] })).toEqual([]);
    // « Paramètres » belongs to the owner of the site.
    expect(cardsFor({ ...access(), isOwner: false }).map((m) => m.id)).not.toContain('parametres');
    expect(committeeHref('banque')).toBe('/admin/brevet/banque');
  });
});
