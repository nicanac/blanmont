import { describe, expect, it } from 'vitest';
import {
  matchLeaderboardEntry,
  nameKey,
  parseSeasonSheet,
  seasonRideDates,
  splitCsvLine,
  splitSheetName,
} from '@/app/lib/carre-vert-season-sheet';

/**
 * A small season shaped like the 2023 workbook: a title line, the `DD/MM` header with its typos
 * (the Sunday 22/01 typed `22/02`, 18-19/03 typed `19/03`, `20/03`), a bank holiday on a Monday,
 * Armistice on a Saturday, then the `PARTICIPATION` totals that must be ignored.
 * Calendar 2023: 21/01 Sat, 22/01 Sun, 18/03 Sat, 19/03 Sun, 10/04 Mon (Easter Monday),
 * 11/11 Sat (Armistice), 12/11 Sun.
 */
const HEADER =
  'CYCLOS,,07/01,08/01,14/01,15/01,21/01,22/02,28/01,29/01,04/02,05/02,19/03,20/03,10/04,11/11,12/11';
const CSV = [
  'SORTIES SAISONS 2023,,,,,,,,,,,,,,,,',
  HEADER,
  // Saturday 1 + Sunday 2 (same weekend, one carré), a Monday holiday, a lone Sunday
  'Dupont Alice,4,1,2,,,,,,,,,,,3,,1',
  // Both weekend days typed 1, plus a Saturday holiday and the Sunday after it
  'Martin Jean-Paul,3,,,,,1,1,,,,,,,,3,1',
  // Van Belle Laurent: compound surname, first name last
  'Van Belle Laurent,2,,,,,,,,,,,1,1,,,',
  'Nobody Here,0,,,,,,,,,,,,,,,',
  'PARTICIPATION,,,,,,,,,,,,,,,,',
  '1° sortie week-end,,19,7,0,18,7,3,18,5,16,4,20,11,0,0,1402',
].join('\n');

const FIXES = { '22/02': '22/01', '19/03': '18/03', '20/03': '19/03' };

describe('splitCsvLine', () => {
  it('keeps quoted commas and trims cells', () => {
    expect(splitCsvLine('a, "b,c" ,d')).toEqual(['a', 'b,c', 'd']);
  });
});

describe('splitSheetName', () => {
  it('takes the last word as the first name', () => {
    expect(splitSheetName('Van Wynsberghe Didier')).toEqual({ lastName: 'Van Wynsberghe', firstName: 'Didier' });
    expect(splitSheetName('Fremy Jean-Paul')).toEqual({ lastName: 'Fremy', firstName: 'Jean-Paul' });
  });

  it('copes with a single word', () => {
    expect(splitSheetName('Madonna')).toEqual({ lastName: 'Madonna', firstName: '' });
  });
});

describe('parseSeasonSheet', () => {
  it('finds the header after the title line and reads every date column', () => {
    const sheet = parseSeasonSheet(CSV, 2023, { headerFixes: FIXES });
    expect(sheet.columns.map((c) => c.isoDate)).toEqual([
      '2023-01-07',
      '2023-01-08',
      '2023-01-14',
      '2023-01-15',
      '2023-01-21',
      '2023-01-22', // typed 22/02
      '2023-01-28',
      '2023-01-29',
      '2023-02-04',
      '2023-02-05',
      '2023-03-18', // typed 19/03
      '2023-03-19', // typed 20/03
      '2023-04-10',
      '2023-11-11',
      '2023-11-12',
    ]);
  });

  it('stops at PARTICIPATION and skips the totals rows', () => {
    const sheet = parseSeasonSheet(CSV, 2023, { headerFixes: FIXES });
    expect(sheet.rows.map((r) => r.rawName)).toEqual(['Dupont Alice', 'Martin Jean-Paul', 'Van Belle Laurent', 'Nobody Here']);
  });

  it('reads the cell codes and keeps the 2 (second ride of the weekend) as an attended date', () => {
    const { rows } = parseSeasonSheet(CSV, 2023, { headerFixes: FIXES });
    expect(rows[0].rides).toEqual([
      { isoDate: '2023-01-07', code: '1' },
      { isoDate: '2023-01-08', code: '2' },
      { isoDate: '2023-04-10', code: '3' },
      { isoDate: '2023-11-12', code: '1' },
    ]);
  });

  it('flags a header that goes back in time when the typo is not fixed', () => {
    const sheet = parseSeasonSheet(CSV, 2023);
    expect(sheet.warnings.some((w) => w.includes('« 28/01 »') && w.includes('header typo'))).toBe(true);
  });

  it('flags two headers that fix to the same date', () => {
    const sheet = parseSeasonSheet(CSV, 2023, { headerFixes: { '22/02': '21/01' } });
    expect(sheet.warnings.some((w) => w.includes('both 2023-01-21'))).toBe(true);
  });

  it('ignores an impossible date', () => {
    const csv = CSV.replace('07/01,08/01', '31/02,08/01');
    const sheet = parseSeasonSheet(csv, 2023, { headerFixes: FIXES });
    expect(sheet.warnings.some((w) => w.includes('« 31/02 » is not a valid date'))).toBe(true);
    expect(sheet.columns).toHaveLength(14);
  });

  it('applies the weekend rule: both days of a weekend are one carré, a Saturday holiday adds none', () => {
    const sheet = parseSeasonSheet(CSV, 2023, { headerFixes: FIXES });
    const warned = sheet.warnings.filter((w) => w.includes('the sheet says'));
    // Alice: weekend 7-8/01 (1) + Easter Monday (1) + weekend 11-12/11 (1) = 3, the sheet says 4.
    expect(warned.some((w) => w.startsWith('Dupont Alice: the sheet says ∑ 4') && w.includes('gives 3'))).toBe(true);
    // Jean-Paul: weekend 21-22/01 (1) + weekend 11-12/11 (1) = 2, the sheet says 3.
    expect(warned.some((w) => w.startsWith('Martin Jean-Paul: the sheet says ∑ 3') && w.includes('gives 2'))).toBe(true);
    // Laurent: weekend 18-19/03 = 1, the sheet says 2.
    expect(warned.some((w) => w.startsWith('Van Belle Laurent: the sheet says ∑ 2') && w.includes('gives 1'))).toBe(true);
  });

  it('throws without a header row', () => {
    expect(() => parseSeasonSheet('a,b\n1,2', 2023)).toThrow(/No header row/);
  });

  it('lists the ride dates somebody attended, sorted', () => {
    const sheet = parseSeasonSheet(CSV, 2023, { headerFixes: FIXES });
    expect(seasonRideDates(sheet)).toEqual([
      '2023-01-07',
      '2023-01-08',
      '2023-01-21',
      '2023-01-22',
      '2023-03-18',
      '2023-03-19',
      '2023-04-10',
      '2023-11-11',
      '2023-11-12',
    ]);
  });
});

describe('nameKey', () => {
  it('drops accents, case, spaces and hyphens', () => {
    expect(nameKey('Van Wynsberghe')).toBe('vanwynsberghe');
    expect(nameKey('Michaël')).toBe('michael');
    expect(nameKey('Jean-Paul')).toBe('jeanpaul');
  });
});

describe('matchLeaderboardEntry', () => {
  const entries = [
    { id: 'a', name: 'Alice Dupont' },
    { id: 'b', name: 'Michaël Moreaux' },
    { id: 'c', name: 'Laurent Vanbelle' },
    { id: 'd', name: 'Moreaux Maxime' },
    { id: 'e', name: 'Jean Martin' },
    { id: 'f', name: 'Jean Martin' },
  ];

  it('matches `First Last` against the sheet `Last First`', () => {
    expect(matchLeaderboardEntry(entries, splitSheetName('Dupont Alice'))?.id).toBe('a');
  });

  it('ignores accents', () => {
    expect(matchLeaderboardEntry(entries, splitSheetName('Moreaux Michael'))?.id).toBe('b');
  });

  it('matches a compound surname written as one word on the app side', () => {
    expect(matchLeaderboardEntry(entries, splitSheetName('Van Belle Laurent'))?.id).toBe('c');
  });

  it('matches a name stored in the sheet order', () => {
    expect(matchLeaderboardEntry(entries, splitSheetName('Moreaux Maxime'))?.id).toBe('d');
  });

  it('returns null for nobody and for an ambiguous name', () => {
    expect(matchLeaderboardEntry(entries, splitSheetName('Nobody Here'))).toBeNull();
    expect(matchLeaderboardEntry(entries, splitSheetName('Martin Jean'))).toBeNull();
  });
});

describe('parseSeasonSheet: wrong season guard', () => {
  it('reads the season named on the title line and finds no problem for that season', () => {
    const sheet = parseSeasonSheet(CSV, 2023, { headerFixes: FIXES });
    expect(sheet.declaredYear).toBe(2023);
    expect(sheet.yearProblem).toBeNull();
  });

  it('refuses the 2023 workbook loaded as 2024 (it gave a member 78 Carrés Verts)', () => {
    const sheet = parseSeasonSheet(CSV, 2024, { headerFixes: FIXES });
    expect(sheet.declaredYear).toBe(2023);
    expect(sheet.yearProblem).toMatch(/saison 2023, pas 2024/);
    expect(sheet.warnings[0]).toBe(sheet.yearProblem);
  });

  it('refuses a sheet without a title when most dates fall on weekdays of that year', () => {
    const untitled = CSV.split('\n').slice(1).join('\n');
    // 2023's calendar read as 2024: 07/01 is a Sunday there, but 14/01, 04/02… shift to weekdays.
    const sheet = parseSeasonSheet(untitled, 2024, { headerFixes: FIXES });
    expect(sheet.declaredYear).toBeNull();
    expect(sheet.yearProblem).toMatch(/jour de semaine non férié/);
  });

  it('accepts an untitled sheet in its own year', () => {
    const untitled = CSV.split('\n').slice(1).join('\n');
    expect(parseSeasonSheet(untitled, 2023, { headerFixes: FIXES }).yearProblem).toBeNull();
  });
});
