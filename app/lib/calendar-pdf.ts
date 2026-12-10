import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { CalendarEvent } from '@/app/types';

/** One text run of a PDF page: its text, left edge, baseline and width (PDF points, origin bottom-left). */
export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

const MONTHS: Record<string, string> = {
  janvier: '01',
  février: '02',
  mars: '03',
  avril: '04',
  mai: '05',
  juin: '06',
  juillet: '07',
  août: '08',
  septembre: '09',
  octobre: '10',
  novembre: '11',
  décembre: '12',
};

const DATE_RE = /^(\d{1,2})\s+(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s+(20\d{2})$/i;
const WEEKDAY_RE = /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)$/i;

/** Column headers of the club's calendar table. The ride name column has no header: it sits left of « Lieu ». */
const HEADERS = {
  location: 'Lieu',
  distances: 'Distances',
  departure: 'Départ',
  address: 'Adresse du rendez-vous',
  remarks: 'Remarques',
  alternative: 'Alternative',
  groupAB: 'Groupe A & B',
  groupC: 'Groupe C',
} as const;

type Column = keyof typeof HEADERS | 'name';
type Columns = { headerY: number; nameRight: number; centers: [Exclude<Column, 'name'>, number][] };

/** A cell line can sit a few points off its row's baseline (two-line cells); further than this it is not the row's. */
const ROW_TOLERANCE = 8;

const center = (it: PdfTextItem): number => it.x + it.width / 2;
const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();

function findColumns(items: PdfTextItem[]): Columns | null {
  const centers: [Exclude<Column, 'name'>, number][] = [];
  let headerY = -Infinity;
  for (const [key, label] of Object.entries(HEADERS) as [Exclude<Column, 'name'>, string][]) {
    const header = items.find((it) => clean(it.str) === label);
    if (!header) continue;
    centers.push([key, center(header)]);
    headerY = Math.max(headerY, header.y);
  }
  const loc = centers.find(([k]) => k === 'location')?.[1];
  const dist = centers.find(([k]) => k === 'distances')?.[1];
  if (loc === undefined || dist === undefined) return null;
  centers.sort((a, b) => a[1] - b[1]);
  // Lieu is as wide on its left as towards Distances: anything further left is the ride name.
  return { headerY, nameRight: loc - (dist - loc) / 2, centers };
}

function columnOf(x: number, cols: Columns): Column {
  if (x < cols.nameRight) return 'name';
  const { centers } = cols;
  for (let i = 0; i < centers.length - 1; i++) {
    if (x < (centers[i][1] + centers[i + 1][1]) / 2) return centers[i][0];
  }
  return centers[centers.length - 1][0];
}

/**
 * Reads the club's yearly calendar (one table row per ride: date, name, place, distances, departure,
 * address, remarks, alternative, group A & B and group C departures) from the text runs of its pages.
 * Columns come from the header positions, so empty cells and two-line cells stay in their column.
 */
export function parseCalendarPages(pages: PdfTextItem[][]): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  let cols: Columns | null = null;

  for (const items of pages) {
    cols = findColumns(items) ?? cols; // a page without the header row keeps the previous layout
    if (!cols) continue;
    const below = items.filter((it) => clean(it.str) && it.y < cols!.headerY - 1);

    const rows = below
      .map((it) => ({ it, m: clean(it.str).match(DATE_RE) }))
      .filter((r): r is { it: PdfTextItem; m: RegExpMatchArray } => r.m !== null)
      .map(({ it, m }) => ({
        y: it.y,
        isoDate: `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, '0')}`,
        cells: {} as Partial<Record<Column, PdfTextItem[]>>,
        dateItem: it,
      }));
    if (rows.length === 0) continue;

    for (const it of below) {
      if (WEEKDAY_RE.test(clean(it.str)) || rows.some((r) => r.dateItem === it)) continue;
      const row = rows.reduce((a, b) => (Math.abs(b.y - it.y) < Math.abs(a.y - it.y) ? b : a));
      if (Math.abs(row.y - it.y) > ROW_TOLERANCE) continue;
      (row.cells[columnOf(center(it), cols)] ??= []).push(it);
    }

    for (const row of rows) {
      // Top line first, then left to right. A wrapped name reads on; other cells list one thing a line.
      const cell = (c: Column): string => {
        const runs = (row.cells[c] ?? []).sort((a, b) => b.y - a.y || a.x - b.x);
        const lineBreak = c === 'name' ? ' ' : ' · ';
        return clean(runs.map((it, i) => (i > 0 && runs[i - 1].y - it.y > 1.5 ? lineBreak : ' ') + it.str).join(''));
      };
      const name = cell('name');
      const address = cell('address');
      events.push({
        id: `temp-${events.length + 1}`,
        isoDate: row.isoDate,
        location: cell('location') || 'Blanmont',
        distances: cell('distances'),
        departure: cell('departure'),
        address: address === 'FECHERE' ? 'Place de Féchère' : address,
        // No field holds the ride name or the group departures: they go with the remarks.
        remarks: [
          name !== 'Club' ? name : '',
          cell('remarks'),
          cell('groupAB') && `Groupe A & B : ${cell('groupAB')}`,
          cell('groupC') && `Groupe C : ${cell('groupC')}`,
        ]
          .filter(Boolean)
          .join(' · '),
        alternative: cell('alternative'),
        group: 'Blanmont',
        gpxUrl: '',
      });
    }
  }

  return events.sort((a, b) => a.isoDate.localeCompare(b.isoDate));
}

/** Text runs of every page of a PDF, with their positions. */
export async function readPdfTextItems(data: Uint8Array): Promise<PdfTextItem[][]> {
  // pdfjs-dist must stay in serverExternalPackages (next.config.ts): bundled, pdf.js cannot load
  // @napi-rs/canvas and fails with "DOMMatrix is not defined".
  const doc = await getDocument({ data }).promise;
  try {
    const pages: PdfTextItem[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      pages.push(
        content.items.flatMap((it) =>
          'str' in it ? [{ str: it.str, x: it.transform[4], y: it.transform[5], width: it.width }] : []
        )
      );
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}
