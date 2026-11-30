import { z } from 'zod';
import { CYCLING_GROUPS } from '@/app/constants/cycling';
import type { Member } from '@/app/types';
import { parseCsv, type CsvCell } from './csv';
import { composeMemberName, memberNameParts } from './member-name';

/**
 * Members CSV (export and import, /admin/members). Never carries roles, admin rights, the login link
 * (authUid), passwords, tokens, photos or timestamps: an import cannot change who may log in or administer.
 */
export const MEMBER_CSV_COLUMNS = [
  { key: 'id', header: 'ID' },
  { key: 'lastName', header: 'Nom' },
  { key: 'firstName', header: 'Prénom' },
  { key: 'email', header: 'Email' },
  { key: 'phone', header: 'Téléphone' },
  { key: 'preferredGroup', header: 'Groupe' },
  { key: 'cotisation2026Status', header: 'Cotisation 2026' },
  { key: 'cotisation2026PaidAt', header: 'Cotisation payée le' },
  { key: 'ffbcLicenseNumber', header: 'Licence FFBC' },
  { key: 'stravaId', header: 'Strava ID' },
  { key: 'iceContactName', header: 'Contact ICE' },
  { key: 'iceContactPhone', header: 'Téléphone ICE' },
  { key: 'iceRelationship', header: 'Lien ICE' },
  { key: 'bio', header: 'Bio' },
] as const;

type MemberCsvKey = (typeof MEMBER_CSV_COLUMNS)[number]['key'];
export type MemberCsvField = Exclude<MemberCsvKey, 'id'>;
/** `name` is not a column: it is the display name composed from Prénom + Nom (#362). */
export type MemberCsvValues = Partial<Record<MemberCsvField | 'name', string>>;

/** Belgian (fr-BE) Excel splits ';' files into columns on open; ',' files are read too. */
export const MEMBER_CSV_SEPARATOR = ';';
export const MAX_MEMBER_IMPORT_ROWS = 1000;
/** Bytes, kept under Next's 1 MB Server Action body limit (JSON escaping of quotes and newlines adds overhead). */
export const MAX_MEMBER_IMPORT_BYTES = 500_000;
export const MEMBER_IMPORT_TOO_LARGE = 'Fichier trop volumineux (500 Ko maximum).';

export const memberCsvHeader = (key: string): string =>
  key === 'name' ? 'Nom, Prénom' : (MEMBER_CSV_COLUMNS.find((c) => c.key === key)?.header ?? key);

export function membersToCsvRows(members: Member[]): CsvCell[][] {
  return [
    MEMBER_CSV_COLUMNS.map((c) => c.header),
    ...members.map((m) => {
      // Members created before the split only have `name`: their parts are derived like in the admin list.
      const parts = memberNameParts(m);
      return MEMBER_CSV_COLUMNS.map((c) => String(c.key === 'firstName' || c.key === 'lastName' ? parts[c.key] : (m[c.key] ?? '')));
    }),
  ];
}

/** Lower-case, accents removed: « Prenom » and « prénom » are the same column. */
const normalizeHeader = (h: string): string => h.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

const text = (max: number): z.ZodString => z.string().max(max, `${max} caractères maximum`);

/** One CSV row; only the columns present in the file are checked. */
export const MemberCsvRowSchema = z
  .object({
    firstName: text(60),
    lastName: text(60),
    email: z.union([z.literal(''), z.email('email invalide').max(200)]),
    phone: text(40),
    preferredGroup: z.enum(['', ...CYCLING_GROUPS], { error: `valeurs permises : ${CYCLING_GROUPS.join(', ')}` }),
    cotisation2026Status: z.enum(['', 'paid', 'pending', 'exempt', 'honorary'], { error: 'valeurs permises : paid, pending, exempt, honorary' }),
    cotisation2026PaidAt: text(40),
    ffbcLicenseNumber: text(40),
    stravaId: text(40),
    iceContactName: text(120),
    iceContactPhone: text(40),
    iceRelationship: text(60),
    bio: text(2000),
  })
  .partial();

export interface MemberImportPlan {
  creates: { line: number; values: MemberCsvValues }[];
  /** null clears the field (empty cell). */
  updates: { line: number; id: string; name: string; changes: Partial<Record<MemberCsvField | 'name', string | null>> }[];
  unchanged: number;
  rejected: { line: number; reason: string }[];
}

// Undo the export's formula guard (toCsv), so an exported file re-imports unchanged.
const unguard = (v: string): string => (/^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v);
const storedText = (m: Record<string, unknown> | undefined, key: string): string => String(m?.[key] ?? '').trim();

/**
 * Plans an import against the stored members (id → record). A row updates the member of its ID column,
 * else the one with the same email (case-insensitive), else creates one. Columns absent from the file are
 * left unchanged. Throws a French message when the whole file is unusable.
 */
export function planMembersImport(csv: string, existing: Map<string, Record<string, unknown>>): MemberImportPlan {
  if (new TextEncoder().encode(csv).length > MAX_MEMBER_IMPORT_BYTES) throw new Error(MEMBER_IMPORT_TOO_LARGE);
  const [header = [], ...records] = parseCsv(csv);
  const columns = header.map((h) => MEMBER_CSV_COLUMNS.find((c) => normalizeHeader(c.header) === normalizeHeader(h))?.key);
  if (!columns.some((k) => k === 'id' || k === 'lastName' || k === 'firstName' || k === 'email')) {
    throw new Error('En-tête non reconnu : le fichier doit reprendre les colonnes d’un export (ID, Nom, Prénom, Email…).');
  }
  // Exports before the split held the full name in « Nom »: reading that as a last name would corrupt every member.
  if (columns.includes('lastName') && !columns.includes('firstName')) {
    throw new Error('Colonne « Prénom » manquante : Nom et Prénom sont deux colonnes. Exportez à nouveau la liste des membres.');
  }
  const duplicate = columns.find((k, i) => k && columns.indexOf(k) !== i);
  if (duplicate) throw new Error(`Colonne « ${memberCsvHeader(duplicate)} » en double.`);
  const rows = records.map((cells, i) => ({ cells, line: i + 2 })).filter((r) => r.cells.some((c) => c.trim() !== ''));
  if (rows.length > MAX_MEMBER_IMPORT_ROWS) {
    throw new Error(`Trop de lignes : ${MAX_MEMBER_IMPORT_ROWS} membres maximum par import.`);
  }

  const byEmail = new Map<string, string>();
  for (const [id, m] of existing) {
    const email = storedText(m, 'email').toLowerCase();
    if (email) byEmail.set(email, id);
  }
  const plan: MemberImportPlan = { creates: [], updates: [], unchanged: 0, rejected: [] };
  const seen = new Map<string, number>();
  const fileEmails = new Map<string, number>(); // email (lower-case) → line that claims it

  for (const { cells, line } of rows) {
    const raw: Record<string, string> = {};
    columns.forEach((key, j) => {
      if (key) raw[key] = unguard((cells[j] ?? '').trim());
    });
    const { id = '', ...fields } = raw;
    const parsed = MemberCsvRowSchema.safeParse(fields);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      plan.rejected.push({ line, reason: `${memberCsvHeader(String(issue.path[0]))} : ${issue.message}` });
      continue;
    }
    const { firstName, lastName, ...others } = parsed.data as MemberCsvValues;
    const values: MemberCsvValues = others;
    const email = (values.email ?? '').toLowerCase();
    if (id && !existing.has(id)) {
      plan.rejected.push({ line, reason: 'ID inconnu : aucun membre avec cet identifiant.' });
      continue;
    }
    const targetId = id || (email ? byEmail.get(email) : undefined);
    const key = targetId ?? (email ? `new:${email}` : '');
    if (key && seen.has(key)) {
      plan.rejected.push({ line, reason: `Même membre que la ligne ${seen.get(key)}.` });
      continue;
    }
    if (key) seen.set(key, line);

    // Nom / Prénom: an absent column keeps the stored part, an empty cell clears it.
    const current = targetId ? existing.get(targetId) : undefined;
    const currentParts = memberNameParts({
      name: storedText(current, 'name'),
      firstName: storedText(current, 'firstName'),
      lastName: storedText(current, 'lastName'),
    });
    const nameColumns = firstName !== undefined || lastName !== undefined;
    const nextParts = memberNameParts({
      firstName: firstName ?? (targetId ? currentParts.firstName : ''),
      lastName: lastName ?? (targetId ? currentParts.lastName : ''),
    });
    const nextName = composeMemberName(nextParts.firstName, nextParts.lastName);
    if (!targetId && !nextName) {
      plan.rejected.push({ line, reason: 'Nom ou Prénom : obligatoire pour un nouveau membre' });
      continue;
    }
    if (targetId && nameColumns && !nextName) {
      plan.rejected.push({ line, reason: 'Nom ou Prénom : ne peuvent pas être tous les deux vides' });
      continue;
    }
    if (targetId && email && byEmail.has(email) && byEmail.get(email) !== targetId) {
      plan.rejected.push({ line, reason: 'Email déjà utilisé par un autre membre.' });
      continue;
    }
    const emailLine = email ? fileEmails.get(email) : undefined;
    if (emailLine) {
      plan.rejected.push({ line, reason: `Email déjà attribué à la ligne ${emailLine} de ce fichier.` });
      continue;
    }
    if (email) fileEmails.set(email, line);
    if (!targetId) {
      plan.creates.push({
        line,
        values: Object.fromEntries(
          Object.entries({ ...values, name: nextName, firstName: nextParts.firstName, lastName: nextParts.lastName }).filter(
            ([, v]) => v !== ''
          )
        ),
      });
      continue;
    }
    const changes: MemberImportPlan['updates'][number]['changes'] = Object.fromEntries(
      Object.entries(values)
        .filter(([k, v]) => v !== storedText(current, k))
        .map(([k, v]) => [k, v === '' ? null : v])
    );
    // The display name "Prénom Nom" is stored with its parts, so they never drift apart (#362).
    if (nameColumns && (nextParts.firstName !== currentParts.firstName || nextParts.lastName !== currentParts.lastName)) {
      changes.firstName = nextParts.firstName || null;
      changes.lastName = nextParts.lastName || null;
      changes.name = nextName;
    }
    if (Object.keys(changes).length === 0) plan.unchanged++;
    else plan.updates.push({ line, id: targetId, name: nextName || storedText(current, 'name'), changes });
  }
  return plan;
}
