import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireSectionAccess = vi.fn();
const getCalendarEvents = vi.fn();
const getLeaderboardEntries = vi.fn();
const getAllAttendance = vi.fn();
const applySeasonImport = vi.fn();
const revalidatePath = vi.fn();
const revalidateCalendarPages = vi.fn();

vi.mock('@/app/lib/auth/admin-access', () => ({ requireSectionAccess: (...a: unknown[]) => requireSectionAccess(...a) }));
vi.mock('@/app/lib/firebase/calendar', () => ({ getCalendarEvents: () => getCalendarEvents() }));
vi.mock('@/app/lib/firebase/leaderboard', () => ({ getLeaderboardEntries: () => getLeaderboardEntries() }));
vi.mock('@/app/lib/firebase/attendance', () => ({ getAllAttendance: () => getAllAttendance() }));
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock('@/app/lib/revalidate-calendar', () => ({ revalidateCalendarPages: () => revalidateCalendarPages() }));
vi.mock('@/app/lib/carre-vert-season-import', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/lib/carre-vert-season-import')>();
  return { ...actual, applySeasonImport: (...a: unknown[]) => applySeasonImport(...a) };
});

import {
  applySeasonImportAction,
  previewSeasonImportAction,
} from '@/app/admin/carre-vert/import/actions';
import { ASSIGN_CREATE } from '@/app/lib/carre-vert-season-assign';

const CSV = [
  'SORTIES 2023,,,,,,,,,,,,',
  'CYCLOS,,07/01,08/01,14/01,21/01,22/01,28/01,29/01,04/02,05/02,11/02,12/02',
  'Dupont Alice,1,1,2,,,,,,,,,',
  'Inconnu Zoe,1,,,1,,,,,,,,',
].join('\n');

function form(fields: { csv?: string; year?: string; fixes?: string; assignments?: string; bytes?: Uint8Array }): FormData {
  const data = new FormData();
  const content = fields.bytes ?? fields.csv;
  if (content !== undefined) data.set('file', new File([content as BlobPart], 'sorties-2023.csv', { type: 'text/csv' }));
  data.set('year', fields.year ?? '2023');
  if (fields.fixes) data.set('fixes', fields.fixes);
  if (fields.assignments) data.set('assignments', fields.assignments);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  requireSectionAccess.mockResolvedValue({ id: 'admin-1' });
  getCalendarEvents.mockResolvedValue([]);
  getLeaderboardEntries.mockResolvedValue([{ id: 'a', name: 'Alice Dupont', group: 'A', rides: 0, dates: [] }]);
  getAllAttendance.mockResolvedValue([]);
  applySeasonImport.mockResolvedValue({
    membersUpdated: 2,
    membersCreated: 1,
    membersSkipped: 0,
    ridesCreated: 3,
    ridesWithAttendance: 3,
  });
});

describe('previewSeasonImportAction', () => {
  it('answers with the plan and the members to choose from, and writes nothing', async () => {
    const result = await previewSeasonImportAction(form({ csv: CSV }));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.preview.year).toBe(2023);
    expect(result.preview.plan.rows.map((r) => [r.rawName, r.matchedId])).toEqual([
      ['Dupont Alice', 'a'],
      ['Inconnu Zoe', null],
    ]);
    expect(result.preview.members).toEqual([{ id: 'a', name: 'Alice Dupont' }]);
    expect(applySeasonImport).not.toHaveBeenCalled();
  });

  it('checks the carre-vert section first', async () => {
    requireSectionAccess.mockRejectedValue(new Error('Accès refusé. Droits administrateur requis.'));
    const result = await previewSeasonImportAction(form({ csv: CSV }));
    expect(requireSectionAccess).toHaveBeenCalledWith('carre-vert');
    expect(result).toEqual({ success: false, message: 'Accès refusé. Droits administrateur requis.' });
    expect(getLeaderboardEntries).not.toHaveBeenCalled();
  });

  it('applies the header corrections it is given', async () => {
    const csv = CSV.replace('22/01', '22/02');
    const plain = await previewSeasonImportAction(form({ csv }));
    const fixed = await previewSeasonImportAction(form({ csv, fixes: JSON.stringify({ '22/02': '22/01' }) }));
    expect(plain.success && plain.preview.columnIssues.map((c) => c.label)).toEqual(['22/02']);
    expect(fixed.success && fixed.preview.columnIssues).toEqual([]);
  });

  it('reads a Windows-1252 export (accents are not valid UTF-8)', async () => {
    const latin1 = Uint8Array.from(Buffer.from(CSV.replace('Zoe', 'Zoé'), 'latin1'));
    const result = await previewSeasonImportAction(form({ bytes: latin1 }));
    expect(result.success && result.preview.plan.rows.map((r) => r.rawName)).toContain('Inconnu Zoé');
  });

  it.each([
    ['no file', { year: '2023' }, /Aucun fichier/],
    ['a season kept on the website', { csv: CSV, year: '2026' }, /seuls les pointages faits sur le site comptent/],
    ['a later season', { csv: CSV, year: '2027' }, /seuls les pointages faits sur le site comptent/],
    ['a year that is no season', { csv: CSV, year: '1999' }, /Saison invalide/],
    ['a text that is no season sheet', { csv: 'a,b\n1,2' }, /Aucune ligne de dates/],
    ['bad corrections', { csv: CSV, fixes: JSON.stringify({ x: 'y' }) }, /Corrections d’en-tête invalides/],
  ])('refuses %s', async (_label, fields, message) => {
    const result = await previewSeasonImportAction(form(fields));
    expect(result.success).toBe(false);
    expect(!result.success && result.message).toMatch(message);
  });

  it('says so when the file holds no attendance', async () => {
    const empty = CSV.replace('Dupont Alice,1,1,2,,,,,,,,,', 'Dupont Alice,0,,,,,,,,,,,').replace(
      'Inconnu Zoe,1,,,1,,,,,,,,',
      'Inconnu Zoe,0,,,,,,,,,,,'
    );
    const result = await previewSeasonImportAction(form({ csv: empty }));
    expect(!result.success && result.message).toMatch(/Aucune présence/);
  });
});

describe('applySeasonImportAction', () => {
  it('refuses a row left without a decision, before writing', async () => {
    const result = await applySeasonImportAction(form({ csv: CSV }));
    expect(result.success).toBe(false);
    expect(!result.success && result.message).toMatch(/sans membre ni décision/);
    expect(applySeasonImport).not.toHaveBeenCalled();
  });

  it('refuses a member id that does not exist', async () => {
    const result = await applySeasonImportAction(form({ csv: CSV, assignments: JSON.stringify({ 'Inconnu Zoe': 'ghost' }) }));
    expect(!result.success && result.message).toMatch(/n’existe plus/);
    expect(applySeasonImport).not.toHaveBeenCalled();
  });

  it('writes the season with the decisions, then refreshes the pages', async () => {
    const result = await applySeasonImportAction(
      form({ csv: CSV, assignments: JSON.stringify({ 'Inconnu Zoe': ASSIGN_CREATE }) })
    );
    expect(result).toEqual({
      success: true,
      stats: expect.objectContaining({ membersUpdated: 2, ridesCreated: 3 }),
    });
    expect(applySeasonImport).toHaveBeenCalledTimes(1);
    expect(applySeasonImport.mock.calls[0][0]).toMatchObject({ assignments: { 'Inconnu Zoe': ASSIGN_CREATE } });
    expect(revalidateCalendarPages).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith('/leaderboard');
  });

  it('checks the carre-vert section first', async () => {
    requireSectionAccess.mockRejectedValue(new Error('Non authentifié. Veuillez vous connecter.'));
    const result = await applySeasonImportAction(form({ csv: CSV }));
    expect(result.success).toBe(false);
    expect(applySeasonImport).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('reports a failed write instead of throwing', async () => {
    applySeasonImport.mockRejectedValue(new Error('Mise à jour de Alice impossible : boom'));
    const result = await applySeasonImportAction(
      form({ csv: CSV, assignments: JSON.stringify({ 'Inconnu Zoe': ASSIGN_CREATE }) })
    );
    expect(result).toEqual({ success: false, message: 'Mise à jour de Alice impossible : boom' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
