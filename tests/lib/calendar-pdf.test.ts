import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCalendarPages, readPdfTextItems, type PdfTextItem } from '@/app/lib/calendar-pdf';
import type { CalendarEvent } from '@/app/types';

const run = (str: string, x: number, y: number, width = 20): PdfTextItem => ({ str, x, y, width });

/** The header row of the club's table (x positions of the 2027 programme). */
const header = (y = 552): PdfTextItem[] => [
  run('Lieu', 259, y, 7),
  run('Distances', 292, y, 15),
  run('Départ', 319, y, 10),
  run('Adresse du rendez-vous', 378, y, 40),
  run('Remarques', 478, y, 19),
  run('Alternative', 565, y, 18),
  run('Groupe A & B', 647, y, 23),
  run('Groupe C', 686, y, 16),
];

describe('parseCalendarPages', () => {
  it('keeps each cell in its column, empty cells included', () => {
    const [ride] = parseCalendarPages([
      [
        ...header(),
        run('Samedi', 132, 318, 12),
        run('27 mars 2027', 153, 317, 21),
        run('Circuit hesbignon', 198, 318, 27),
        run('Meux', 258, 318, 8),
        run('85-120', 294, 318, 11),
        run('8h30', 321, 318, 8),
        run('Salle Noss Monjone - Rue du village 2 - 5081 MEUX', 358, 317, 81),
        run('Départ FECHERE possible', 466, 320, 42),
        run('A CONFIRMER', 475, 315, 24),
        run('FECHERE - 13h', 646, 318, 25),
      ],
    ]);
    expect(ride).toMatchObject({
      isoDate: '2027-03-27',
      location: 'Meux',
      distances: '85-120',
      departure: '8h30',
      address: 'Salle Noss Monjone - Rue du village 2 - 5081 MEUX',
      remarks: 'Circuit hesbignon · Départ FECHERE possible · A CONFIRMER · Groupe A & B : FECHERE - 13h',
      alternative: '',
      group: 'Blanmont',
    });
  });

  it('reads a club ride from Féchère with only the group C departure', () => {
    const [ride] = parseCalendarPages([
      [
        ...header(),
        run('Dimanche', 130, 514, 16),
        run('10 janvier 2027', 152, 514, 24),
        run('Club', 208, 514, 7),
        run('Blanmont', 255, 514, 15),
        run('70-90', 295, 514, 9),
        run('9h', 322, 514, 4),
        run('FECHERE', 390, 514, 17),
        run('FECHERE - 9h', 682, 514, 24),
      ],
    ]);
    expect(ride).toMatchObject({
      location: 'Blanmont',
      address: 'Place de Féchère',
      remarks: 'Groupe C : FECHERE - 9h',
      alternative: '',
    });
  });

  it('uses the previous page layout when a page has no header row', () => {
    const events = parseCalendarPages([
      [...header(), run('Samedi', 132, 500, 12), run('2 janvier 2027', 153, 500, 22), run('Blanmont', 255, 500, 15)],
      [run('Dimanche', 130, 500, 16), run('3 janvier 2027', 153, 500, 22), run('Namur', 257, 500, 11)],
    ]);
    expect(events.map((e) => [e.isoDate, e.location])).toEqual([
      ['2027-01-02', 'Blanmont'],
      ['2027-01-03', 'Namur'],
    ]);
  });

  it('finds nothing in a document without the table header', () => {
    expect(parseCalendarPages([[run('Samedi', 132, 500), run('2 janvier 2027', 153, 500)]])).toEqual([]);
  });
});

describe('the 2027 club programme (tests/fixtures/calendrier-2027.pdf)', () => {
  let events: CalendarEvent[];
  const on = (isoDate: string) => events.find((e) => e.isoDate === isoDate);

  beforeAll(async () => {
    events = parseCalendarPages(await readPdfTextItems(new Uint8Array(readFileSync('tests/fixtures/calendrier-2027.pdf'))));
  }, 60_000);

  it('reads every ride of the year once', () => {
    expect(events).toHaveLength(112);
    expect(new Set(events.map((e) => e.isoDate)).size).toBe(112);
    expect(events[0].isoDate).toBe('2027-01-02');
    expect(events.at(-1)?.isoDate).toBe('2027-12-26');
  });

  it('keeps the winter Saturday alternative out of the address and the groups', () => {
    expect(on('2027-01-02')).toMatchObject({
      location: 'Blanmont',
      distances: '70-90',
      departure: '13h',
      address: 'Place de Féchère',
      remarks: '',
      alternative: 'Terrain de foot de Tourinnes ou Padel de MSG · A CONFIRMER LORS DU SONDAGE',
    });
  });

  it('reads two-line names, distances and alternatives', () => {
    expect(on('2027-03-20')).toMatchObject({
      location: 'Temploux',
      remarks: 'Social Ride - Sylvain Moniquet & Tom Paquot · DATE ET DETAILS · A CONFIRMER',
    });
    expect(on('2027-06-13')).toMatchObject({
      location: 'Tourinnes',
      distances: '35-40-55-65 · 50-75-100 - 18',
      departure: '',
      remarks: 'La Blanmontoise VTT Gravel & Famille',
    });
    expect(on('2027-05-01')?.alternative).toBe(
      'Duvel on Tour (90-165 kms) - Breendonk-Dorp 58 - 2870 PUURS · Vers la Citadelle (80-120 kms) - Centre sportif - 5030 BEUZET'
    );
  });

  it('reads both group departures when a ride has them', () => {
    expect(on('2027-10-30')?.remarks).toBe(
      'La route du peket · Départ FECHERE - 8h30 · Groupe A & B : FECHERE - 13h · Groupe C : FECHERE - 8h30'
    );
    expect(on('2027-12-26')).toMatchObject({
      location: 'Namur',
      distances: '',
      departure: '10h30',
      address: 'Citadelle de Namur (départ en car) - A CONFIRMER',
      remarks: 'Cyclocross de Namur · Groupe C : FECHERE - 9h',
    });
  });
});
