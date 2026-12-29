import { describe, expect, it } from 'vitest';
import { EQUIPMENT_DATA } from '@/app/data/equipment';
import { parseDay, parsePurchases } from '@/app/lib/shop/purchase-import';

const TODAY = '2026-12-29';
const read = (text: string) => parsePurchases(text, EQUIPMENT_DATA, TODAY);

describe('past Gobik orders from a spreadsheet', () => {
  it('groups the lines of one order, by name, code or Gobik reference', () => {
    const { purchases, problems } = read(
      [
        'Date;Référence;Article;Taille;Quantité;Reçue le',
        '12/03/2025;F-101;Maillot CX PRO Unisex;M;4;30/04/2025',
        '2025-03-12;F-101;maicxpro;2XL;2;',
        '12/03/2025;F-101;short sleeve jersey cx pro;M;1;',
        '01/09/2024;;Veste Homme;L;3;',
        '',
      ].join('\n')
    );
    expect(problems).toEqual([]);
    expect(purchases).toEqual([
      { orderedAt: '2024-09-01', lines: [{ equipmentId: 'VesteHO', equipmentName: 'Veste Homme', size: 'L', quantity: 3 }] },
      {
        orderedAt: '2025-03-12',
        reference: 'F-101',
        receivedAt: '2025-04-30',
        lines: [
          { equipmentId: 'MaiCXPRO', equipmentName: 'Maillot CX PRO Unisex', size: 'M', quantity: 5 },
          { equipmentId: 'MaiCXPRO', equipmentName: 'Maillot CX PRO Unisex', size: 'XXL', quantity: 2 },
        ],
      },
    ]);
  });

  it('leaves out what it is not sure of, with the line and the reason', () => {
    const { purchases, problems } = read(
      [
        'Date,Article,Taille,Quantité',
        '31/02/2025,Veste Homme,L,3',
        '01/01/2030,Veste Homme,L,3',
        '01/09/2024,Casquette,L,3',
        '01/09/2024,Veste Homme,9XL,3',
        '01/09/2024,Veste Homme,L,trois',
        '01/09/2024,Veste Homme,L,0',
      ].join('\n')
    );
    expect(purchases).toEqual([]);
    expect(problems.map((p) => p.line)).toEqual([2, 3, 4, 5, 6]);
    expect(problems[2].message).toContain('Casquette');
  });

  it('refuses a name shared by two articles', () => {
    const twins = EQUIPMENT_DATA.slice(0, 2).map((e) => ({ ...e, name: 'Maillot' }));
    const { problems } = parsePurchases('Date;Article;Taille;Quantité\n01/09/2024;Maillot;M;1', twins, TODAY);
    expect(problems[0].message).toContain('plusieurs articles');
  });

  it('names the missing columns', () => {
    expect(read('Article;Taille\nVeste Homme;L').error).toBe('Colonne manquante : Date, Quantité');
  });

  it('reads Belgian and ISO days only', () => {
    expect([parseDay('1/2/2025'), parseDay('01.02.2025'), parseDay('2025-02-01')]).toEqual(Array(3).fill('2025-02-01'));
    expect([parseDay('2/2025'), parseDay('29/02/2025'), parseDay(''), parseDay(undefined)]).toEqual([null, null, null, null]);
  });
});
