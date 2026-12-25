import { describe, expect, it } from 'vitest';
import { DEFAULT_ADMIN_ACCESS, type MyAdminAccess } from '@/app/constants/admin-sections';
import { getAdminBreadcrumbs } from '@/app/admin/components/admin-nav';
import { sectionForPath } from '@/app/constants/admin-sections';
import { petalsDone } from '@/app/components/brevet/comite/CommitteeDiploma';
import { committeeNext } from '@/app/components/brevet/comite/CommitteeHub';
import { missionAtLine } from '@/app/components/brevet/comite/CommitteeLogbook';
import { sideOf, viewOf, WHOLE } from '@/app/components/brevet/comite/PetalMap';
import { searchHowTos } from '@/app/lib/brevet/howto-search';
import { isPracticePath } from '@/app/lib/brevet/paths';
import { courseOf, EMPTY_PROGRESS, mergeProgress, parseProgress, withCourse, type BrevetProgress, type CourseProgress } from '@/app/lib/brevet/progress';
import { cardsFor } from '@/app/lib/comite/cards';
import { PETALS } from '@/app/lib/comite/catalogue';
import { COMMITTEE_HOWTOS } from '@/app/lib/comite/howto';
import { officerRows, orphanStages } from '@/app/lib/comite/officers';
import { leavingLink } from '@/app/lib/comite/practice';

const ADMIN: MyAdminAccess = { isAdmin: true, isOwner: true, sections: [] };
const TREASURER: MyAdminAccess = { isAdmin: false, isOwner: false, sections: DEFAULT_ADMIN_ACCESS['Trésorier'] };
const TODAY = '2027-01-10';
const stamp = (doneAt = '2027-01-02T09:00:00.000Z', level: 1 | 2 | 3 = 3) => ({ doneAt, level });
const stamped = (ids: string[]): CourseProgress => ({ stamps: Object.fromEntries(ids.map((id) => [id, stamp()])), cards: {} });

describe('what to do next', () => {
  const cards = cardsFor(TREASURER);
  const all = stamped(cards.map((m) => m.id));

  it('follows the officer through their own stages', () => {
    expect(committeeNext(EMPTY_PROGRESS, cards, TODAY)).toEqual({ href: `/admin/brevet/${cards[0].id}`, label: 'Prendre le départ' });
    expect(committeeNext(stamped([cards[0].id]), cards, TODAY)).toEqual({ href: `/admin/brevet/${cards[1].id}`, label: `Continuer : ${cards[1].title}` });
    expect(committeeNext(all, cards, TODAY).href).toBe('/admin/brevet/epreuve');
  });

  it('then keeps the memory fresh', () => {
    const graduate = { ...all, exam: { passedAt: TODAY, score: 100 } };
    expect(committeeNext(graduate, cards, TODAY).href).toBe('/admin/brevet/certificat');
    expect(committeeNext({ ...graduate, cards: { a: { box: 0, due: TODAY }, b: { box: 1, due: '2027-02-01' } } }, cards, TODAY)).toEqual({ href: '/admin/brevet/revision', label: 'Réviser 1 question' });
  });
});

describe('the map', () => {
  it('shows a petal whole, inside the sheet', () => {
    for (const petal of PETALS) {
      const { x, y, zoom } = viewOf(petal);
      expect(zoom, petal.id).toBeGreaterThanOrEqual(WHOLE.zoom);
      expect(zoom, petal.id).toBeLessThanOrEqual(2.4);
      for (const [px, py] of petal.route.legs.flat()) {
        expect(Math.abs(px - x) * zoom, petal.id).toBeLessThanOrEqual(50);
        expect(Math.abs(py - y) * zoom, petal.id).toBeLessThanOrEqual(50);
      }
    }
  });

  it('writes the names of neighbours on different sides', () => {
    for (const petal of PETALS) {
      const { controls } = petal.route;
      for (let i = 1; i < controls.length - 1; i += 1) {
        const side = sideOf(petal, i);
        // Never over another post on the same line.
        const covered = controls.some((o, j) => j > 0 && j < controls.length - 1 && j !== i && Math.abs(o.y - controls[i].y) < 2.5 && (side === 'left' ? o.x < controls[i].x && controls[i].x - o.x < 12 : side === 'right' && o.x > controls[i].x && o.x - controls[i].x < 12));
        expect(covered, `${petal.id} ${controls[i].name}`).toBe(false);
      }
    }
  });

  it('follows the stage under the eyes', () => {
    const middles = [{ id: 'a', y: -20 }, { id: 'b', y: 300 }, { id: 'c', y: 700 }];
    expect([-50, 0, 300, 900].map((line) => missionAtLine(middles, line))).toEqual([null, 'a', 'b', 'c']);
  });
});

describe('the diploma', () => {
  it('names the petals that are complete, and only those of the officer', () => {
    const cards = cardsFor(TREASURER);
    const money = cards.filter((m) => m.petal === 'tresorerie').map((m) => m.id);
    expect(petalsDone(cards, stamped(money).stamps)).toEqual(['La trésorerie']);
    expect(petalsDone(cards, stamped(money.slice(1)).stamps)).toEqual([]);
    expect(petalsDone(cardsFor(ADMIN), stamped(cardsFor(ADMIN).map((m) => m.id)).stamps)).toHaveLength(5);
  });
});

describe('the table of the officers', () => {
  const officers = [
    { id: 'a', name: 'Anne', roles: ['Trésorier'], access: TREASURER },
    { id: 'b', name: 'Bruno', roles: ['Trésorier'], access: TREASURER },
    { id: 'm', name: 'Membre', roles: ['Member'], access: { isAdmin: false, isOwner: false, sections: [] } },
  ];
  const progress: Record<string, BrevetProgress> = {
    a: { stamps: { profil: stamp('2027-03-01T00:00:00.000Z') }, cards: {}, committee: { stamps: { boutique: stamp(undefined, 2) }, cards: {}, exam: { passedAt: '2027-01-05T09:00:00.000Z', score: 80 } } },
  };
  const rows = officerRows(officers, progress);

  it('starts with those who have not begun, and leaves the members out', () => {
    expect(rows.map((r) => r.id)).toEqual(['b', 'a']);
    expect(rows[0]).toMatchObject({ score: null, last: null });
    // The members' course does not count here.
    expect(rows[1]).toMatchObject({ score: 80, last: '2027-01-05T09:00:00.000Z' });
    expect(rows[1].stages.filter((s) => s.level > 0)).toEqual([{ id: 'boutique', petal: 'tresorerie', level: 2 }]);
  });

  it('names the pages that nobody has learnt', () => {
    const orphans = orphanStages(rows);
    expect(orphans).toContain('banque');
    expect(orphans).not.toContain('boutique');
  });
});

describe('the progress of an officer', () => {
  const member: BrevetProgress = { stamps: { profil: stamp() }, cards: {} };

  it('keeps the two courses apart in one record', () => {
    const both = withCourse(member, 'committee', stamped(['banque']));
    expect(courseOf(both, 'members').stamps).toHaveProperty('profil');
    expect(courseOf(both, 'committee').stamps).toEqual({ banque: stamp() });
    expect(withCourse(both, 'members', stamped([])).committee?.stamps).toHaveProperty('banque');
    expect(courseOf(member, 'committee')).toEqual(EMPTY_PROGRESS);
  });

  it('survives the trip to the database, and two browsers', () => {
    const phone = withCourse(member, 'committee', stamped(['banque']));
    const desk = withCourse(member, 'committee', { ...stamped(['boutique']), exam: { passedAt: TODAY, score: 90 } });
    const merged = mergeProgress(parseProgress(JSON.parse(JSON.stringify(phone))), desk);
    expect(Object.keys(merged.committee!.stamps).sort()).toEqual(['banque', 'boutique']);
    expect(merged.committee!.exam?.score).toBe(90);
    expect(parseProgress({ ...member, committee: { stamps: { 'x/y': stamp() }, cards: 'no' } })).toEqual(member);
  });
});

describe('the addresses', () => {
  it('belong to the back office, for every officer', () => {
    for (const p of ['/admin/brevet', '/admin/brevet/banque', '/admin/brevet/certificat']) {
      expect(sectionForPath(p), p).toBe('dashboard');
      expect(isPracticePath(p), p).toBe(false);
    }
    expect(getAdminBreadcrumbs('/admin/brevet/banque').map((c) => c.label)).toEqual(expect.arrayContaining(['Le Brevet du comité', 'Rapprocher la banque']));
  });
});

describe('« Comment faire… »', () => {
  it('finds an answer with the words of an officer', () => {
    const first = (q: string): string | undefined => searchHowTos(q, COMMITTEE_HOWTOS)[0]?.id;
    expect(first('billets')).toBe('payer-especes');
    expect(searchHowTos('mot de passe', COMMITTEE_HOWTOS).map((h) => h.id)).toContain('mot-de-passe');
    expect(searchHowTos('zzzz', COMMITTEE_HOWTOS)).toEqual([]);
  });
});

describe('a link of the practice', () => {
  const origin = 'https://club.example';
  const read = (href: string, download = '') => leavingLink({ href, download }, origin);
  it('stays in the back office, or says what would have left it', () => {
    expect(read('/admin/members')).toBeNull();
    expect(read('/calendrier')).toMatchObject({ kind: 'page', what: '/calendrier' });
    expect(read('mailto:claire%40exemple.be?subject=x')).toMatchObject({ kind: 'message', what: 'claire@exemple.be' });
    expect(read('https://wa.me/32470')).toMatchObject({ kind: 'site', what: 'wa.me' });
    expect(read('blob:https://club.example/1', 'commande.csv')).toMatchObject({ kind: 'download', what: 'commande.csv' });
    // The hub closes the practice: it is a page about the course.
    expect(read('/admin/brevet')).toMatchObject({ kind: 'page' });
  });
});
