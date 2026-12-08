import { describe, it, expect } from 'vitest';
import { csvCell, escapeCsvFormula } from '@/app/lib/csv';

describe('CSV encoding & formula neutralization', () => {
  it('prefixes dangerous formula triggers (=, +, -, @, tab, CR) with a single quote', () => {
    expect(escapeCsvFormula('=cmd|"/C calc"!A0')).toBe('\'=cmd|"/C calc"!A0');
    expect(escapeCsvFormula('+SUM(A1:A2)')).toBe('\'+SUM(A1:A2)');
    expect(escapeCsvFormula('-1+1')).toBe('\'-1+1');
    expect(escapeCsvFormula('@SUM(1,1)')).toBe('\'@SUM(1,1)');
    expect(escapeCsvFormula('\t=1')).toBe("'\t=1");
    expect(escapeCsvFormula('\r=1')).toBe("'\r=1");
  });

  it('escapes quotes and leaves normal text & numbers clean inside double-quoted cells', () => {
    expect(csvCell('Jean "le grimpeur"')).toBe('"Jean ""le grimpeur"""');
    expect(csvCell('=HYPERLINK("https://evil.test","click")')).toBe('"\'=HYPERLINK(""https://evil.test"",""click"")"');
    expect(csvCell(42)).toBe('"42"');
    expect(csvCell(-2)).toBe('"-2"');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });
});
