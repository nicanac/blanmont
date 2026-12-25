import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXAM_OBJECTIVES } from '@/app/components/brevet/Arrival';
import { ACTS, CATALOGUE, cardOf, missionFor } from '@/app/lib/brevet/catalogue';
import { ROUTE } from '@/app/lib/brevet/course';
import { neededOf, scoreOf } from '@/app/lib/brevet/exam';
import { HOWTOS } from '@/app/lib/brevet/howto';
import { MISSIONS, missionById } from '@/app/lib/brevet/missions';
import { OBJECTIVES } from '@/app/lib/brevet/missions/epreuve';
import { EXAM_PASS, MISSION_COUNT } from '@/app/lib/brevet/progress';
import { pageOf } from '@/app/lib/brevet/screens';

/** The lessons follow the site: a renamed button, a moved page or a lost question breaks here, not in front of a member. */

const root = path.resolve(__dirname, '../..');
const lessonsDir = path.join(root, 'app/lib/brevet');

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'brevet' ? [] : sources(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}
/** Typographic and straight apostrophes, no-break spaces and entities read the same on the screen. */
const plain = (text: string): string =>
  text.replace(/&apos;|&#39;|&rsquo;|’/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;|[  ]/g, ' ').replace(/\s+/g, ' ');

const site = plain(sources(path.join(root, 'app')).map((f) => fs.readFileSync(f, 'utf8')).join('\n'));
const club = plain(fs.readFileSync(path.join(lessonsDir, 'world.ts'), 'utf8') + JSON.stringify(ROUTE.controls));

const labelsOf = (file: string): string[] =>
  // A label computed from the club's data is `**${…}**`: only the written ones are checked.
  [...fs.readFileSync(file, 'utf8').replace(/\$\{[^}]*\}/g, '§').matchAll(/\*\*([^*\n]+)\*\*/g)].map((m) => plain(m[1])).filter((label) => !label.includes('§'));

describe('labels printed in bold', () => {
  const files = [...fs.readdirSync(path.join(lessonsDir, 'missions')).map((f) => path.join(lessonsDir, 'missions', f)), path.join(lessonsDir, 'howto.ts')];
  /** Words the learner types, printed in bold too. */
  const TYPED = ['coupe', 'Hesbaye', 'Coupe vent'];

  it.each(files.map((f) => [path.basename(f), f]))('%s names only what the site shows', (_, file) => {
    const lost = labelsOf(file).filter((label) => !TYPED.includes(label) && !site.includes(label) && !club.includes(label));
    expect(lost).toEqual([]);
  });

  it('are found at all', () => {
    expect(files.flatMap(labelsOf).length).toBeGreaterThan(60);
  });
});

describe('the course', () => {
  it('has one mission per village, in the order of the road', () => {
    expect(CATALOGUE).toHaveLength(MISSION_COUNT);
    expect(CATALOGUE.map((m) => m.control)).toEqual(Array.from({ length: MISSION_COUNT }, (_, i) => i + 1));
    expect(ROUTE.controls).toHaveLength(MISSION_COUNT + 2);
    expect(CATALOGUE.map((m) => m.act)).toEqual([...CATALOGUE.map((m) => m.act)].sort());
    expect(Object.keys(ACTS)).toHaveLength(3);
  });

  it('teaches every card of the catalogue, and nothing else', () => {
    expect(MISSIONS.map((m) => m.id)).toEqual(CATALOGUE.map((m) => m.id));
    for (const m of MISSIONS) expect(m).toMatchObject(cardOf(m.id)!);
    expect(missionById('inconnu')).toBeUndefined();
  });

  it('starts and works on screens the practice can draw', () => {
    for (const m of MISSIONS) {
      expect(pageOf(m.start.split('?')[0]).name, m.id).not.toBe('other');
      for (const step of m.steps) {
        if (typeof step.at === 'string') expect(pageOf(step.at.split('?')[0]).name, `${m.id} ${step.id}`).not.toBe('other');
      }
    }
  });

  it('says in every mission what to do, what to keep and what to remember', () => {
    for (const m of MISSIONS) {
      expect(m.steps.length, m.id).toBeGreaterThanOrEqual(3);
      expect(new Set(m.steps.map((s) => s.id)).size, m.id).toBe(m.steps.length);
      expect(m.keep.length, m.id).toBeGreaterThanOrEqual(2);
      expect(m.keep.length, m.id).toBeLessThanOrEqual(3);
      expect(m.questions.length, m.id).toBeGreaterThanOrEqual(2);
      // Learning by doing: most steps are done, not read.
      expect(m.steps.filter((s) => s.done).length, m.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('asks questions with one right answer and ids that the progress can store', () => {
    const questions = MISSIONS.flatMap((m) => m.questions);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    for (const q of questions) {
      expect(q.id).toMatch(/^[a-z0-9-]{1,60}$/);
      expect(q.options.length, q.id).toBeGreaterThanOrEqual(3);
      expect(q.options[q.answer], q.id).toBeDefined();
      expect(new Set(q.options).size, q.id).toBe(q.options.length);
      expect(q.because, q.id).not.toBe('');
    }
  });
});

describe('the exam', () => {
  it('holds the number of objectives the hub announces', () => {
    expect(OBJECTIVES).toHaveLength(EXAM_OBJECTIVES);
    expect(new Set(OBJECTIVES.map((o) => o.id)).size).toBe(OBJECTIVES.length);
  });

  it('sends each missed objective to a mission', () => {
    for (const o of OBJECTIVES) expect(cardOf(o.review), o.id).toBeDefined();
  });

  it('never tells how: no bold label in the objectives', () => {
    for (const o of OBJECTIVES) if (typeof o.text === 'string') expect(o.text, o.id).not.toContain('**');
  });

  it('counts the score', () => {
    expect(neededOf(10, EXAM_PASS)).toBe(8);
    expect(scoreOf(OBJECTIVES.slice(0, 8).map((o) => o.id), OBJECTIVES)).toBe(80);
    expect(scoreOf(['inconnu'], OBJECTIVES)).toBe(0);
  });
});

describe('« Comment faire… »', () => {
  it('has unique entries that lead to existing missions', () => {
    expect(new Set(HOWTOS.map((h) => h.id)).size).toBe(HOWTOS.length);
    for (const h of HOWTOS) if (h.mission) expect(cardOf(h.mission), h.id).toBeDefined();
  });

  it('leads to existing pages', () => {
    for (const { href, id } of HOWTOS) {
      const route = href.split('#')[0].replace(/^\//, '');
      const page = ['app', 'app/(public)'].some((dir) => fs.existsSync(path.join(root, dir, route, 'page.tsx')));
      expect(page, `${id}: ${href}`).toBe(true);
    }
  });
});

describe('the page hint', () => {
  it('finds the mission of a page and of what is under it', () => {
    expect(missionFor('/calendrier')?.id).toBe('calendrier');
    expect(missionFor('/profile')?.id).toBe('profil');
    expect(missionFor('/profile/pass')?.id).toBe('pass');
    expect(missionFor('/traces/abc')?.id).toBe('parcours');
    expect(missionFor('/profiles')).toBeUndefined();
    expect(missionFor('/')).toBeUndefined();
  });
});
