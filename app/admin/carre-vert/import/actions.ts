'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { getLeaderboardEntries } from '@/app/lib/firebase/leaderboard';
import { getAllAttendance } from '@/app/lib/firebase/attendance';
import { revalidateCalendarPages } from '@/app/lib/revalidate-calendar';
import { FIRST_WEBSITE_SEASON } from '@/app/lib/carre-vert-season-assign';
import {
  parseSeasonSheet,
  type ColumnIssue,
  type ParsedSeasonSheet,
} from '@/app/lib/carre-vert-season-sheet';
import {
  ASSIGN_CREATE,
  ASSIGN_SKIP,
  applySeasonImport,
  planSeasonImport,
  unresolvedRows,
  type ApplySeasonStats,
  type SeasonAssignments,
  type SeasonImportPlan,
} from '@/app/lib/carre-vert-season-import';
import { pluralize } from '@/app/utils/format';

/** A season workbook is a few dozen KB; anything near this is not one. */
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const FIRST_SEASON = 2000;

const FixesSchema = z.record(z.string().regex(/^\d{1,2}\/\d{1,2}$/), z.string().regex(/^\d{1,2}\/\d{1,2}$/));
const AssignmentsSchema = z.record(z.string(), z.string());

export interface SeasonPreview {
  year: number;
  fileName: string;
  columnCount: number;
  columnIssues: ColumnIssue[];
  warnings: string[];
  plan: SeasonImportPlan;
  /** Every member of the leaderboard, for the « choisir un membre » menu of a row that matches nobody. */
  members: { id: string; name: string }[];
}

export type SeasonPreviewResult =
  | { success: true; preview: SeasonPreview }
  | { success: false; message: string };

export type SeasonApplyResult =
  | { success: true; stats: ApplySeasonStats }
  | { success: false; message: string };

/** UTF-8 first; Excel on Windows saves « Texte CSV » in Windows-1252, which is not valid UTF-8 once accented. */
function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

interface ReadInput {
  csv: string;
  fileName: string;
  year: number;
  fixes: Record<string, string>;
  sheet: ParsedSeasonSheet;
}

/** Reads and validates the form: file, season and header corrections. Throws a French message. */
async function readForm(formData: FormData): Promise<ReadInput> {
  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) throw new Error('Aucun fichier fourni.');
  if (file.size > MAX_FILE_BYTES) throw new Error('Fichier trop volumineux pour un tableau de sorties (2 Mo maximum).');

  const year = Number.parseInt(String(formData.get('year') ?? ''), 10);
  if (!Number.isInteger(year) || year < FIRST_SEASON) {
    throw new Error(`Saison invalide : indiquez une année entre ${FIRST_SEASON} et ${FIRST_WEBSITE_SEASON - 1}.`);
  }
  if (year >= FIRST_WEBSITE_SEASON) {
    throw new Error(
      `Depuis ${FIRST_WEBSITE_SEASON}, seuls les pointages faits sur le site comptent : cette saison ne s’importe plus.`
    );
  }

  let fixes: Record<string, string> = {};
  const rawFixes = String(formData.get('fixes') ?? '').trim();
  if (rawFixes) {
    const parsed = FixesSchema.safeParse(JSON.parse(rawFixes));
    if (!parsed.success) throw new Error('Corrections d’en-tête invalides (format JJ/MM attendu).');
    fixes = parsed.data;
  }

  const csv = decodeCsv(await file.arrayBuffer());
  let sheet: ParsedSeasonSheet;
  try {
    sheet = parseSeasonSheet(csv, year, { headerFixes: fixes });
  } catch {
    throw new Error('Aucune ligne de dates (JJ/MM) trouvée : ce n’est pas un tableau de sorties.');
  }
  // A sheet that names another season (or follows another year's weekdays) is refused outright.
  if (sheet.yearProblem) throw new Error(sheet.yearProblem);
  return { csv, fileName: file.name, year, fixes, sheet };
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'Erreur inattendue.');

/** Step 1: reads the file against the database and returns the plan. Writes nothing. */
export async function previewSeasonImportAction(formData: FormData): Promise<SeasonPreviewResult> {
  try {
    await requireSectionAccess('carre-vert');
    const { fileName, year, sheet } = await readForm(formData);

    const [events, entries, attendance] = await Promise.all([
      getCalendarEvents(),
      getLeaderboardEntries(),
      getAllAttendance(),
    ]);
    if (sheet.rows.every((r) => r.rides.length === 0)) {
      return { success: false, message: 'Aucune présence trouvée dans ce fichier (cellules 1, 2 ou 3).' };
    }

    return {
      success: true,
      preview: {
        year,
        fileName,
        columnCount: sheet.columns.length,
        columnIssues: sheet.columnIssues,
        warnings: sheet.warnings,
        plan: planSeasonImport({ sheet, events, entries, attendance }),
        members: entries
          .map((e) => ({ id: e.id, name: e.name }))
          .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      },
    };
  } catch (error) {
    console.error('previewSeasonImportAction failed:', error);
    return { success: false, message: messageOf(error) };
  }
}

/**
 * Step 2: writes the season. The file is read again here, never trusted from the browser's preview;
 * `assignments` says what to do with each row that matched nobody.
 */
export async function applySeasonImportAction(formData: FormData): Promise<SeasonApplyResult> {
  try {
    await requireSectionAccess('carre-vert');
    const { sheet } = await readForm(formData);

    const parsedAssignments = AssignmentsSchema.safeParse(JSON.parse(String(formData.get('assignments') || '{}')));
    if (!parsedAssignments.success) throw new Error('Choix des membres invalides.');
    const assignments: SeasonAssignments = parsedAssignments.data;

    const [events, entries] = await Promise.all([getCalendarEvents(), getLeaderboardEntries()]);

    // A chosen member must exist: an id typed by hand is not a member.
    const ids = new Set(entries.map((e) => e.id));
    for (const choice of Object.values(assignments)) {
      if (choice !== ASSIGN_CREATE && choice !== ASSIGN_SKIP && !ids.has(choice)) {
        throw new Error('Un membre choisi n’existe plus : relancez la vérification.');
      }
    }
    const open = unresolvedRows(sheet, entries, assignments);
    if (open.length > 0) {
      throw new Error(`${pluralize(open.length, 'ligne')} sans membre ni décision : choisissez-en un, créez-le ou ignorez la ligne.`);
    }

    const stats = await applySeasonImport({ sheet, events, entries, assignments });

    revalidateCalendarPages();
    revalidatePath('/leaderboard');
    revalidatePath('/admin/carre-vert');
    return { success: true, stats };
  } catch (error) {
    console.error('applySeasonImportAction failed:', error);
    return { success: false, message: messageOf(error) };
  }
}
