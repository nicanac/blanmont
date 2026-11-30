import { describe, it, expect } from 'vitest';
import { parseCsv, toCsv } from '@/app/lib/csv';
import {
  MEMBER_CSV_COLUMNS,
  MAX_MEMBER_IMPORT_BYTES,
  MAX_MEMBER_IMPORT_ROWS,
  MEMBER_CSV_SEPARATOR,
  MemberCsvRowSchema,
  membersToCsvRows,
  planMembersImport,
} from '@/app/lib/members-csv';
import type { Member } from '@/app/types';

const BOM = String.fromCharCode(0xfeff);

const member = (id: string, extra: Partial<Member> = {}): Member => ({
  id,
  name: id,
  role: ['Member'],
  bio: '',
  photoUrl: '/images/default-avatar.png',
  ...extra,
});

const stored = (...members: Member[]): Map<string, Record<string, unknown>> =>
  new Map(members.map(({ id, ...rest }) => [id, { ...rest, authUid: `uid-${id}` }]));

const exportCsv = (members: Member[]): string => BOM + toCsv(membersToCsvRows(members), MEMBER_CSV_SEPARATOR);

describe('toCsv / parseCsv', () => {
  it('quotes separators, quotes and newlines and guards formula cells', () => {
    expect(toCsv([['a;b', 'Léa "L"', 'l1\nl2', '=1+1', '+32 470', '@x', '-1', '\tA']], ';')).toBe(
      `"a;b";"Léa ""L""";"l1\nl2";"'=1+1";"'+32 470";"'@x";"'-1";"'\tA"`
    );
  });

  it('parses quoted cells, CRLF, a BOM and an empty last cell', () => {
    expect(parseCsv(BOM + '"ID";"Nom"\r\n"1";"a;""b""\r\nc"\r\n2;\r\n')).toEqual([
      ['ID', 'Nom'],
      ['1', 'a;"b"\r\nc'],
      ['2', ''],
    ]);
  });

  it('detects a comma-separated file from its header', () => {
    expect(parseCsv('Nom,Email\n"Doe; John",j@example.test')).toEqual([
      ['Nom', 'Email'],
      ['Doe; John', 'j@example.test'],
    ]);
  });

  it('reads back what it writes', () => {
    const rows = [['x', 'y;z'], ['"q"', 'a\nb'], ['', 'é']];
    expect(parseCsv(toCsv(rows, ';'))).toEqual(rows);
  });
});

describe('MemberCsvRowSchema', () => {
  it('accepts empty optional cells and checks emails, groups and statuses', () => {
    expect(MemberCsvRowSchema.safeParse({ firstName: 'A', lastName: 'B', email: '', preferredGroup: '' }).success).toBe(true);
    expect(MemberCsvRowSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
    expect(MemberCsvRowSchema.safeParse({ preferredGroup: 'Z' }).success).toBe(false);
    expect(MemberCsvRowSchema.safeParse({ cotisation2026Status: 'payé' }).success).toBe(false);
    expect(MemberCsvRowSchema.safeParse({ lastName: 'x'.repeat(61) }).success).toBe(false);
  });
});

describe('planMembersImport', () => {
  const alice = member('m1', {
    name: 'Alice Martin; "Ali"',
    firstName: 'Alice',
    lastName: 'Martin; "Ali"',
    email: 'Alice@Example.test',
    phone: '+32 470 12 34 56',
    preferredGroup: 'A',
    cotisation2026Status: 'paid',
    bio: 'Ligne 1\nLigne 2',
    iceContactName: '=HYPERLINK("x")',
  });
  const bob = member('m2', { name: 'Bob', email: 'bob@example.test', role: ['Admin'] });

  it('re-imports an export with zero changes (round trip)', () => {
    const plan = planMembersImport(exportCsv([alice, bob]), stored(alice, bob));
    expect(plan).toEqual({ creates: [], updates: [], unchanged: 2, rejected: [] });
  });

  it('exports Nom and Prénom as two columns, right after the ID', () => {
    expect(MEMBER_CSV_COLUMNS.slice(0, 3).map((c) => c.header)).toEqual(['ID', 'Nom', 'Prénom']);
    const [header, row] = membersToCsvRows([alice, member('m9', { name: 'Jean Van Den Broeck' })]);
    expect(header.slice(0, 3)).toEqual(['ID', 'Nom', 'Prénom']);
    expect(row.slice(0, 3)).toEqual(['m1', 'Martin; "Ali"', 'Alice']);
    // A member created before the split gets its parts derived, like in the list.
    expect(membersToCsvRows([member('m9', { name: 'Jean Van Den Broeck' })])[1].slice(0, 3)).toEqual([
      'm9',
      'Van Den Broeck',
      'Jean',
    ]);
  });

  it('plans creates, updates (by id or email, case-insensitive) and rejects with a reason', () => {
    const csv = [
      'ID;Nom;Prénom;Email;Groupe',
      'm1;Durand;Alice;alice@example.test;B',
      ';Bob;;BOB@EXAMPLE.TEST;C',
      ';Martin;Carla;carla@example.test;A',
      'nope;Dan;Dan;;A',
      ';Eve;Eve;eve@example;A',
      ';Fay;Fay;;Z',
      ';Alice;Bis;alice@example.test;A',
      ';;;;',
    ].join('\n');
    const plan = planMembersImport(csv, stored(alice, bob));
    expect(plan.updates).toEqual([
      {
        line: 2,
        id: 'm1',
        name: 'Alice Durand',
        changes: { firstName: 'Alice', lastName: 'Durand', name: 'Alice Durand', email: 'alice@example.test', preferredGroup: 'B' },
      },
      {
        line: 3,
        id: 'm2',
        name: 'Bob',
        changes: { firstName: null, lastName: 'Bob', name: 'Bob', email: 'BOB@EXAMPLE.TEST', preferredGroup: 'C' },
      },
    ]);
    expect(plan.creates).toEqual([
      {
        line: 4,
        values: { name: 'Carla Martin', firstName: 'Carla', lastName: 'Martin', email: 'carla@example.test', preferredGroup: 'A' },
      },
    ]);
    expect(plan.rejected.map((r) => [r.line, r.reason])).toEqual([
      [5, 'ID inconnu : aucun membre avec cet identifiant.'],
      [6, 'Email : email invalide'],
      [7, expect.stringMatching(/^Groupe : valeurs permises/)],
      [8, 'Même membre que la ligne 2.'],
    ]);
  });

  it('keeps the stored part when only one name column is in the file', () => {
    const plan = planMembersImport('ID;Prénom\nm1;Alicia', stored(alice));
    expect(plan.updates).toEqual([
      {
        line: 2,
        id: 'm1',
        name: 'Alicia Martin; "Ali"',
        changes: { firstName: 'Alicia', lastName: 'Martin; "Ali"', name: 'Alicia Martin; "Ali"' },
      },
    ]);
  });

  it('leaves a member created before the split alone when the file repeats its derived parts', () => {
    const jean = member('m7', { name: 'Jean Van Den Broeck' });
    const csv = exportCsv([jean]);
    expect(planMembersImport(csv, stored(jean))).toEqual({ creates: [], updates: [], unchanged: 1, rejected: [] });
    const plan = planMembersImport('ID;Nom;Prénom\nm7;Peeters;Jean', stored(jean));
    expect(plan.updates[0].changes).toEqual({ firstName: 'Jean', lastName: 'Peeters', name: 'Jean Peeters' });
  });

  it('needs a Nom or a Prénom for a new member and never empties both on an update', () => {
    const plan = planMembersImport('ID;Nom;Prénom;Email\n;;;new@example.test\nm1;;;', stored(alice));
    expect(plan.rejected.map((r) => [r.line, r.reason])).toEqual([
      [2, 'Nom ou Prénom : obligatoire pour un nouveau membre'],
      [3, 'Nom ou Prénom : ne peuvent pas être tous les deux vides'],
    ]);
  });

  it('matches the Prénom header without its accent and refuses a file that still has one name column', () => {
    expect(planMembersImport('ID;Prenom\nm1;Alice', stored(alice)).unchanged).toBe(1);
    expect(() => planMembersImport('ID;Nom\nm1;Alice Martin', stored(alice))).toThrow(/Prénom/);
  });

  it('leaves absent columns unchanged and clears a field on an empty cell', () => {
    const plan = planMembersImport('ID;Téléphone\nm1;', stored(alice));
    expect(plan.updates).toEqual([{ line: 2, id: 'm1', name: alice.name, changes: { phone: null } }]);
  });

  it('refuses to move an email onto another member', () => {
    const plan = planMembersImport('ID;Email\nm1;bob@example.test', stored(alice, bob));
    expect(plan.rejected).toEqual([{ line: 2, reason: 'Email déjà utilisé par un autre membre.' }]);
  });

  it('refuses an email that another row of the same file already assigns', () => {
    const carl = member('m3', { email: 'carl@example.test' });
    const csv = [
      'ID;Nom;Prénom;Email',
      'm1;Alice;Alice;new@example.test',
      'm3;Carl;Carl;NEW@example.test',
      ';Zoé;Zoé;new@example.test',
      ';Yan;Yan;yan@example.test',
      'm3;Carl;Carl;yan@example.test',
    ].join('\n');
    const plan = planMembersImport(csv, stored(alice, carl));
    expect(plan.updates.map((u) => u.line)).toEqual([2]);
    expect(plan.creates.map((c) => c.line)).toEqual([5]);
    expect(plan.rejected).toEqual([
      { line: 3, reason: 'Email déjà attribué à la ligne 2 de ce fichier.' },
      { line: 4, reason: 'Email déjà attribué à la ligne 2 de ce fichier.' },
      { line: 6, reason: 'Même membre que la ligne 3.' },
    ]);
  });

  it('caps the file in bytes, not characters', () => {
    const accents = 'Nom\n' + 'é'.repeat(MAX_MEMBER_IMPORT_BYTES / 2 + 1);
    expect(accents.length).toBeLessThan(MAX_MEMBER_IMPORT_BYTES);
    expect(() => planMembersImport(accents, new Map())).toThrow(/500 Ko/);
  });

  it('ignores role, admin and login columns', () => {
    const csv = 'ID;Nom;Prénom;Rôles;role;isAdmin;authUid\nm2;Bob;;Admin;Admin;true;x\n;New;Nina;Admin;Admin;true;x';
    const plan = planMembersImport(csv, stored(bob));
    expect(plan.updates).toEqual([
      { line: 2, id: 'm2', name: 'Bob', changes: { firstName: null, lastName: 'Bob', name: 'Bob' } },
    ]);
    expect(plan.creates).toEqual([{ line: 3, values: { name: 'Nina New', firstName: 'Nina', lastName: 'New' } }]);
  });

  it('rejects an unknown header, duplicate columns and too many rows', () => {
    expect(() => planMembersImport('foo;bar\n1;2', new Map())).toThrow(/En-tête non reconnu/);
    expect(() => planMembersImport('Nom;nom;Prénom\na;b;c', new Map())).toThrow(/en double/);
    const many = ['Nom;Prénom', ...Array.from({ length: MAX_MEMBER_IMPORT_ROWS + 1 }, (_, i) => `M${i};P`)].join('\n');
    expect(() => planMembersImport(many, new Map())).toThrow(/Trop de lignes/);
  });
});
