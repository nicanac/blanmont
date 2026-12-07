import { describe, expect, it } from 'vitest';
import { detectDelimiter, parseSeasonSheet } from '@/app/lib/carre-vert-season-sheet';

/**
 * Header shaped like the 2023 workbook, typos included: the Sunday 22/01 typed `22/02`, the
 * weekend 18-19/03 typed `19/03` and `20/03`. Easter Monday is 10/04/2023, Armistice Saturday 11/11.
 */
const HEADER = 'CYCLOS,,07/01,08/01,21/01,22/02,28/01,29/01,11/03,12/03,19/03,20/03,25/03,10/04,11/11,12/11';
const CSV = [
  'SORTIES SAISONS 2023,,,,,,,,,,,,,,,',
  HEADER,
  'Dupont Alice,3,1,2,,,,,,,,,,3,,1',
  'PARTICIPATION,,,,,,,,,,,,,,,',
].join('\n');
const FIXES = { '22/02': '22/01', '19/03': '18/03', '20/03': '19/03' };

describe('column issues (what the import screen asks the admin to check)', () => {
  it('flags the Wednesday and the plain Monday, and suggests the Sunday after a Saturday column', () => {
    const { columnIssues } = parseSeasonSheet(CSV, 2023);
    expect(columnIssues).toEqual([
      // 22/02 is a Wednesday and breaks the order (28/01 follows it); the column before is Saturday 21/01.
      { label: '22/02', reasons: ['weekday', 'out-of-order'], suggestion: '22/01' },
      // 20/03 is a Monday, no holiday; the column before it is a Sunday: no guess.
      { label: '20/03', reasons: ['weekday'] },
    ]);
  });

  it('reads public holidays on a weekday as normal (Easter Monday 10/04/2023)', () => {
    const { columnIssues } = parseSeasonSheet(CSV, 2023, { headerFixes: FIXES });
    expect(columnIssues).toEqual([]);
  });

  it('flags both columns of a repeated date', () => {
    const { columnIssues } = parseSeasonSheet(CSV, 2023, { headerFixes: { ...FIXES, '22/02': '21/01' } });
    expect(columnIssues.map((c) => [c.label, c.reasons])).toEqual([
      ['21/01', ['duplicate']],
      ['22/02', ['duplicate']],
    ]);
  });
});

describe('delimiter', () => {
  it('picks the commoner of comma and semicolon', () => {
    expect(detectDelimiter(CSV)).toBe(',');
    expect(detectDelimiter(CSV.replace(/,/g, ';'))).toBe(';');
  });

  it('reads an Excel export that separates with semicolons', () => {
    const sheet = parseSeasonSheet(CSV.replace(/,/g, ';'), 2023, { headerFixes: FIXES });
    expect(sheet.columns).toHaveLength(14);
    expect(sheet.rows[0].rides).toHaveLength(4);
  });
});
