import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDatabase, getRealAdminDatabase } from '@/app/lib/firebase/admin';
import { isPractising } from '@/app/lib/practice-club/mode';
import { CLUB_ROLES, checkIsAdmin, foldRole, normalizeRoles } from '@/app/constants/roles';
import {
  ADMIN_SECTION_IDS,
  DEFAULT_ADMIN_ACCESS,
  MATRIX_ROLES,
  matrixRoleNameError,
  sectionForPath,
  type AdminSectionId,
  type MatrixRole,
} from '@/app/constants/admin-sections';
import {
  getSessionUser,
  getSessionUserFromRequest,
  isSessionAdmin,
  verifyAdminRequest,
  type SessionUser,
} from './session';
import { isOwnerEmail, isSessionOwner } from './session-token';

/** Back-office RBAC (spec: docs/admin-rbac.md). The server is the guard; hiding UI is cosmetic. */

export { sectionForPath };

const MATRIX_NODE = 'settings/admin-access';
const CACHE_TTL_MS = 60_000;
const READ_TIMEOUT_MS = 5_000;

export type { MatrixRole };

export interface AdminAccessMatrix {
  /**
   * The matrix columns, in display order: the built-in club roles still shown (MATRIX_ROLES minus the
   * removed ones), then the roles created on /admin/acces (custom: true), in creation order.
   */
  roleDefs: MatrixRole[];
  /** Section ids per role key of roleDefs. A missing role has no section. */
  roles: Record<string, AdminSectionId[]>;
  updatedAt: string | null;
  updatedBy: { id: string; name: string } | null;
}

/** Key of a created role: stable when the role is renamed, safe as an RTDB key (no `.`, `/`, `#`…). */
export const CUSTOM_ROLE_KEY = /^custom-[a-z0-9-]{1,60}$/;
export const CUSTOM_ROLE_LIMIT = 30;
const BUILTIN_KEYS = MATRIX_ROLES.map((r) => r.key);

// shortcut: per-instance memory cache. proxy.ts and the server actions can run in separate instances,
// so a save clears only its own instance; the others follow within CACHE_TTL_MS (spec: within a minute).
let cache: { matrix: AdminAccessMatrix; expiresAt: number } | null = null;

export function clearAdminAccessCache(): void {
  cache = null;
}

function sectionsOf(stored: Record<string, unknown> | undefined): AdminSectionId[] {
  return ADMIN_SECTION_IDS.filter((id) => stored?.[id] === true);
}

/**
 * Keeps the built-in roles not marked removed, the well-formed created roles and the sections stored as
 * `true`; anything else in the node is ignored.
 */
function fromStored(raw: unknown): AdminAccessMatrix {
  const node = (raw ?? {}) as {
    roles?: Record<string, Record<string, unknown> | undefined>;
    customRoles?: Record<string, { label?: unknown; order?: unknown } | undefined>;
    hiddenRoles?: Record<string, unknown>;
    updatedAt?: unknown;
    updatedBy?: { id?: unknown; name?: unknown } | null;
  };
  const builtins = MATRIX_ROLES.filter(({ key }) => node.hiddenRoles?.[key] !== true).map(
    ({ key, label }): MatrixRole => ({ key, label, custom: false })
  );
  const customs = Object.entries(node.customRoles ?? {})
    .filter(([key, def]) => CUSTOM_ROLE_KEY.test(key) && typeof def?.label === 'string' && def.label.trim() !== '')
    .map(([key, def]) => ({ key, label: String(def?.label).trim(), order: typeof def?.order === 'number' ? def.order : 0 }))
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key))
    .slice(0, CUSTOM_ROLE_LIMIT)
    .map(({ key, label }): MatrixRole => ({ key, label, custom: true }));
  const roleDefs = [...builtins, ...customs];
  const by = node.updatedBy;
  return {
    roleDefs,
    roles: Object.fromEntries(roleDefs.map(({ key }) => [key, sectionsOf(node.roles?.[key])])),
    updatedAt: typeof node.updatedAt === 'string' ? node.updatedAt : null,
    updatedBy:
      by && typeof by.id === 'string' && typeof by.name === 'string' ? { id: by.id, name: by.name } : null,
  };
}

function defaultMatrix(): AdminAccessMatrix {
  return {
    roleDefs: MATRIX_ROLES.map(({ key, label }) => ({ key, label, custom: false })),
    roles: Object.fromEntries(
      MATRIX_ROLES.map(({ key }) => [key, ADMIN_SECTION_IDS.filter((id) => DEFAULT_ADMIN_ACCESS[key]?.includes(id))])
    ),
    updatedAt: null,
    updatedBy: null,
  };
}

/**
 * The matrix to show and to edit: during a practice, the one of the invented club. It never decides who may enter
 * (allowedAdminSections reads the real one), so an exercise opens and closes nothing.
 */
export async function getAdminAccessMatrix(): Promise<AdminAccessMatrix> {
  if (!isPractising()) return enforcedMatrix();
  const snapshot = await getAdminDatabase().ref(MATRIX_NODE).once('value');
  return snapshot.exists() ? fromStored(snapshot.val()) : defaultMatrix();
}

/** The matrix from RTDB /settings/admin-access (defaults while absent). Throws when it cannot be read. */
async function enforcedMatrix(): Promise<AdminAccessMatrix> {
  if (cache && cache.expiresAt > Date.now()) return cache.matrix;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const snapshot = await Promise.race([
      getRealAdminDatabase().ref(MATRIX_NODE).once('value'),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('admin-access read timed out')), READ_TIMEOUT_MS);
      }),
    ]);
    const matrix = snapshot.exists() ? fromStored(snapshot.val()) : defaultMatrix();
    cache = { matrix, expiresAt: Date.now() + CACHE_TTL_MS };
    return matrix;
  } finally {
    clearTimeout(timer);
  }
}

/** Exact match on the role key, label or a synonym: no substring match ("Trésorier adjoint" is not "Trésorier"). */
export function hasMatrixRole(roles: string[] | string | null | undefined, roleKey: string): boolean {
  const def = CLUB_ROLES.find((r) => r.key === roleKey);
  if (!def) return false;
  const names = [def.key, def.label, ...def.synonyms].map((n) => n.toLowerCase());
  return normalizeRoles(roles).some((r) => names.includes(r.toLowerCase()));
}

/** Whether a member's stored roles hold this matrix column: built-in by key/label/synonym, created by its name. */
export function holdsMatrixRole(roles: string[] | string | null | undefined, def: MatrixRole): boolean {
  if (!def.custom) return hasMatrixRole(roles, def.key);
  const name = foldRole(def.label);
  return normalizeRoles(roles).some((r) => foldRole(r) === name);
}

/** What a non-admin's roles open in a matrix: the union over the roles they hold. */
export function sectionsOfRoles(held: string[] | string | null | undefined, { roleDefs, roles }: Pick<AdminAccessMatrix, 'roleDefs' | 'roles'>): AdminSectionId[] {
  const granted = new Set(roleDefs.filter((def) => holdsMatrixRole(held, def)).flatMap((def) => roles[def.key] ?? []));
  return ADMIN_SECTION_IDS.filter((id) => granted.has(id));
}

/** Sections the session may open: admin → all; otherwise the union over its roles; none if the matrix is unreadable. */
export async function allowedAdminSections(session: SessionUser | null): Promise<AdminSectionId[]> {
  if (!session) return [];
  if (isSessionAdmin(session)) return [...ADMIN_SECTION_IDS];
  if (normalizeRoles(session.role).length === 0) return []; // no role at all: no database read
  try {
    return sectionsOfRoles(session.role, await enforcedMatrix());
  } catch (error) {
    console.error('[admin-access] Access matrix unreadable, admins only:', error);
    return [];
  }
}

export async function canAccessSection(session: SessionUser | null, id: AdminSectionId): Promise<boolean> {
  return (await allowedAdminSections(session)).includes(id);
}

/** Section guard for Server Actions. Throws the same French errors as requireAdminSession. */
export async function requireSectionAccess(id: AdminSectionId): Promise<SessionUser> {
  const session = await getSessionUser();
  if (!session) {
    throw new Error('Non authentifié. Veuillez vous connecter.');
  }
  if (!(await canAccessSection(session, id))) {
    throw new Error('Accès refusé. Droits administrateur requis.');
  }
  return session;
}

/** Section guard for API route handlers: same shape and 401/403 answers as verifyAdminRequest. */
export async function verifySectionRequest(
  request: NextRequest,
  id: AdminSectionId
): Promise<{ authorized: true; user: SessionUser } | { authorized: false; response: NextResponse }> {
  const session = await getSessionUserFromRequest(request);
  if (session && (await canAccessSection(session, id))) {
    return { authorized: true, user: session };
  }
  // Denied (an admin always passes above): verifyAdminRequest answers 401/403 and records the security alert.
  return verifyAdminRequest(request);
}

const SectionListSchema = z
  .array(z.enum(ADMIN_SECTION_IDS as [AdminSectionId, ...AdminSectionId[]]))
  .max(ADMIN_SECTION_IDS.length);

const AdminAccessInputSchema = z.object({
  /** Sections per role key: a shown built-in role or a role of customRoles. */
  roles: z.record(z.string(), SectionListSchema),
  /** Created roles, in display order. Absent = none. */
  customRoles: z
    .array(z.object({ key: z.string().regex(CUSTOM_ROLE_KEY), label: z.string().trim().min(2).max(40) }))
    .max(CUSTOM_ROLE_LIMIT)
    .optional(),
  /** Built-in roles removed from the matrix (they then open nothing). Absent = none. */
  hiddenRoles: z.array(z.enum(BUILTIN_KEYS as [string, ...string[]])).optional(),
});

/**
 * Validates and stores the matrix: `{ roles: { [roleKey]: sectionId[] }, customRoles?: [{ key, label }],
 * hiddenRoles?: builtInKey[] }`, with updatedAt/updatedBy. Unknown role keys or section ids are rejected,
 * as are created names that clash with a club role or with each other. Admin-only (checked again here).
 */
export async function saveAdminAccessMatrix(
  input: unknown,
  adminSession: SessionUser
): Promise<AdminAccessMatrix> {
  if (!isSessionAdmin(adminSession)) {
    throw new Error('Accès refusé. Droits administrateur requis.');
  }
  const parsed = AdminAccessInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error('Matrice d’accès invalide : rôle ou section inconnu.');
  }
  const customs = parsed.data.customRoles ?? [];
  const hidden = new Set(parsed.data.hiddenRoles ?? []);
  customs.forEach(({ key, label }, i) => {
    if (customs.findIndex((c) => c.key === key) !== i) throw new Error('Matrice d’accès invalide : rôle en double.');
    const reason = matrixRoleNameError(label, customs.slice(0, i).map((c) => c.label));
    if (reason) throw new Error(reason);
  });
  const roleDefs: MatrixRole[] = [
    ...MATRIX_ROLES.filter(({ key }) => !hidden.has(key)).map(({ key, label }) => ({ key, label, custom: false })),
    ...customs.map(({ key, label }) => ({ key, label, custom: true })),
  ];
  const known = new Set(roleDefs.map((r) => r.key));
  // A removed built-in role may still be sent (it is dropped); any other unknown key is refused.
  if (Object.keys(parsed.data.roles).some((key) => !known.has(key) && !hidden.has(key))) {
    throw new Error('Matrice d’accès invalide : rôle ou section inconnu.');
  }
  const roles = Object.fromEntries(
    roleDefs.map(({ key }) => [key, ADMIN_SECTION_IDS.filter((id) => parsed.data.roles[key]?.includes(id))])
  );
  const matrix: AdminAccessMatrix = {
    roleDefs,
    roles,
    updatedAt: new Date().toISOString(),
    updatedBy: { id: adminSession.id, name: adminSession.name },
  };
  await getAdminDatabase()
    .ref(MATRIX_NODE)
    .set({
      roles: Object.fromEntries(
        Object.entries(roles).map(([key, ids]) => [key, Object.fromEntries(ids.map((id) => [id, true]))])
      ),
      customRoles: Object.fromEntries(customs.map(({ key, label }, order) => [key, { label, order }])),
      hiddenRoles: Object.fromEntries([...hidden].map((key) => [key, true])),
      updatedAt: matrix.updatedAt,
      updatedBy: matrix.updatedBy,
    });
  clearAdminAccessCache();
  return matrix;
}

interface MemberFields {
  role?: unknown;
  email?: unknown;
  authUid?: unknown;
  isAdmin?: unknown;
}

function grantsAdmin(member: MemberFields | null | undefined): boolean {
  if (!member) return false;
  return checkIsAdmin({
    role: normalizeRoles(member.role as string[] | string | null),
    email: typeof member.email === 'string' ? member.email : null,
    isAdmin: member.isAdmin === true,
  });
}

export function isOwnerRecord(member: MemberFields | null | undefined): boolean {
  return isOwnerEmail(typeof member?.email === 'string' ? member.email : null);
}

// A repeated role grants nothing more: the stored list and a deduplicated copy sign the same (#262).
const roleSignature = (roles: unknown): string =>
  [...new Set(normalizeRoles(roles as string[] | string | null).map((r) => r.toLowerCase()))]
    .sort()
    .join('|') || 'member';

/**
 * Role assignment stays admin-only, even for a role that has the members section: a delegated (non-admin)
 * session may not change roles or the login link (authUid), touch an account with admin rights, or create
 * one (e.g. by setting an ADMIN_EMAILS address). Non-owner admins also cannot mutate or delete owner accounts.
 * Returns the French refusal, or null when allowed.
 */
export function delegatedMemberChangeError(
  session: SessionUser,
  stored: MemberFields | null,
  changes: MemberFields,
  options?: { isDelete?: boolean }
): string | null {
  if (isOwnerRecord(stored) && !isSessionOwner(session)) {
    return 'Seul le propriétaire du site peut modifier ou supprimer ce compte.';
  }
  if (isSessionAdmin(session)) return null;
  if (grantsAdmin(stored)) return 'Seul un administrateur peut modifier un compte administrateur.';
  if (options?.isDelete && isOfficer(stored)) {
    return 'Seul un administrateur peut supprimer le compte d’un responsable.';
  }
  if ('role' in changes && roleSignature(changes.role) !== roleSignature(stored?.role)) {
    return 'Seul un administrateur peut attribuer des rôles.';
  }
  if (
    'email' in changes &&
    isOfficer(stored) &&
    String(changes.email ?? '').trim().toLowerCase() !== String(stored?.email ?? '').trim().toLowerCase()
  ) {
    // The login email decides who logs in as this officer.
    return 'Seul un administrateur peut modifier l’email d’un responsable.';
  }
  if ('authUid' in changes && (changes.authUid ?? null) !== (stored?.authUid ?? null)) {
    return 'Seul un administrateur peut modifier le compte de connexion d’un membre.';
  }
  if (grantsAdmin({ ...stored, ...changes })) {
    return 'Seul un administrateur peut attribuer des droits administrateur.';
  }
  return null;
}

const COTISATION_STATUSES = ['paid', 'pending', 'exempt', 'honorary'] as const;

/**
 * The only fields a delegate may still write on an account that `delegatedMemberChangeError` shields (an
 * owner or admin record): the cotisation. They grant nothing and decide no login, so the Secrétaire who
 * records payments can keep an admin's cotisation up to date without being able to touch roles, email or
 * password (the takeover paths the shield exists for).
 */
export const COTISATION_FIELDS = ['cotisation2026Status', 'cotisation2026PaidAt'] as const;

export type CotisationOnlyResult =
  | { ok: true; changes: Record<string, string> }
  | { ok: false; error: string };

/**
 * For a session the shield refuses: the cotisation fields of `changes`, validated, to write instead of the
 * whole payload. Null when the shield is not the reason for the refusal (another rule applies, keep its
 * message) or when `changes` carries no cotisation field (nothing the shield may let through).
 */
export function delegatedCotisationOnly(
  session: SessionUser,
  stored: MemberFields | null,
  changes: Record<string, unknown>
): CotisationOnlyResult | null {
  const shielded =
    (isOwnerRecord(stored) && !isSessionOwner(session)) || (!isSessionAdmin(session) && grantsAdmin(stored));
  if (!shielded || !COTISATION_FIELDS.some((key) => key in changes)) return null;

  const status = changes.cotisation2026Status;
  const paidAt = changes.cotisation2026PaidAt;
  if (status !== undefined && !(COTISATION_STATUSES as readonly unknown[]).includes(status)) {
    return { ok: false, error: 'Statut de cotisation invalide.' };
  }
  if (paidAt !== undefined && (typeof paidAt !== 'string' || !/^(\d{4}-\d{2}-\d{2})?$/.test(paidAt))) {
    return { ok: false, error: 'Date de règlement invalide.' };
  }
  return {
    ok: true,
    changes: Object.fromEntries(
      COTISATION_FIELDS.filter((key) => key in changes).map((key) => [key, changes[key] as string])
    ),
  };
}

/**
 * An officer: any role other than Membre. A built-in role (Trésorier…), a created one, or any other
 * specialty ("Traceur", "Resp. membres"…), since an admin may open back-office sections to it on /admin/acces.
 * Exact names only: "Resp. membres" is an officer even though it contains "membre".
 */
function isOfficer(stored: MemberFields | null): boolean {
  return normalizeRoles(stored?.role as string[] | string | null).some((r) => !hasMatrixRole(r, 'Member'));
}

/** Setting a password means logging in as that member: only an admin may do it for an admin or an officer. */
export function delegatedPasswordResetError(session: SessionUser, stored: MemberFields | null): string | null {
  if (isSessionAdmin(session)) return null;
  return grantsAdmin(stored) || isOfficer(stored)
    ? 'Seul un administrateur peut réinitialiser le mot de passe d’un responsable.'
    : null;
}
