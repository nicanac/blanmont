import type { User } from '../types';

export interface RoleDefinition {
  key: string;
  label: string;
  description: string;
  badgeStyle: string;
  synonyms: string[];
  isAdmin?: boolean;
}

export const CLUB_ROLES: RoleDefinition[] = [
  {
    key: 'Capitaine de Route',
    label: 'Capitaine de Route',
    description: 'Encadrement des pelotons, pointage Carré Vert et sécurité des sorties.',
    badgeStyle: 'bg-vert/10 text-vert-strong dark:text-vert-vif border-vert/30',
    synonyms: ['capitaine', 'capitaine de route', 'captain', 'road captain'],
  },
  {
    key: 'Président',
    label: 'Président',
    description: 'Direction générale du club, représentation officielle et assemblées.',
    badgeStyle: 'bg-brand/10 text-brand-strong dark:text-brand-soft border-brand/30',
    synonyms: ['président', 'president', 'President'],
    isAdmin: true,
  },
  {
    key: 'Trésorier',
    label: 'Trésorier',
    description: 'Gestion financière, cotisations annuelles et commandes d\'équipements.',
    badgeStyle: 'bg-ambre/10 text-ambre-ink dark:text-ambre border-ambre/30',
    synonyms: ['trésorier', 'tresorier', 'treasurer'],
  },
  {
    key: 'Secrétaire',
    label: 'Secrétaire',
    description: 'Gestion des adhésions, convocations, PV et correspondances officielles.',
    badgeStyle: 'bg-hydro/8 text-hydro dark:text-hydro-soft border-hydro/30',
    synonyms: ['secrétaire', 'secretaire', 'secretary'],
  },
  {
    key: 'Admin',
    label: 'Administrateur',
    description: 'Accès intégral au back-office, gestion des utilisateurs et configuration.',
    badgeStyle: 'bg-ink text-white border-white/10',
    synonyms: ['admin', 'administrateur', 'webmaster', 'WebMaster'],
    isAdmin: true,
  },
  {
    key: 'Member',
    label: 'Membre',
    description: 'Cycliste adhérent du club participant aux sorties et rituels.',
    badgeStyle: 'bg-paper-2 text-ink-3 border-line dark:bg-night-3 dark:text-snow-3 dark:border-night-line',
    synonyms: ['member', 'membre', 'cycliste', 'adhérent', 'adherent'],
  },
];

/**
 * Privileged email addresses granted admin access regardless of assigned roles.
 * Read from the server-only ADMIN_EMAILS environment variable (comma-separated) on each call,
 * so no personal address is committed to the repository.
 * In the browser this is always empty: client code relies on the server-issued `isAdmin` flag.
 */
export function getAdminEmails(): string[] {
  const raw = typeof process !== 'undefined' ? process.env.ADMIN_EMAILS : undefined;
  if (!raw) return [];
  return raw
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);
}

/**
 * Role names, keys, labels and synonyms that grant admin privileges.
 * Derived centrally from CLUB_ROLES where isAdmin is true.
 */
export const ADMIN_ROLES: string[] = CLUB_ROLES
  .filter((r) => r.isAdmin)
  .flatMap((r) => [r.key, r.label, ...r.synonyms])
  .filter((val, idx, arr) => arr.indexOf(val) === idx);

/**
 * Normalizes an array or single value of roles into a clean string array.
 */
export function normalizeRoles(roles: string[] | string | undefined | null): string[] {
  if (!roles) return [];
  if (Array.isArray(roles)) {
    return roles.map((r) => String(r).trim()).filter(Boolean);
  }
  return [String(roles).trim()].filter(Boolean);
}

/** A role spelling for comparisons: lower case, no accents, one space ("Vice-Président" = "vice président"). */
export function foldRole(role: string): string {
  return role
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\s\-_.]+/g, ' ')
    .trim();
}

/**
 * Job titles listed as a standard role's synonym for its rights, but printed as a badge of their own:
 * a WebMaster has the Admin rights and both badges stay.
 */
const OWN_BADGE_TITLES = new Set(['webmaster']);

/** What a role spelling names: the standard role it spells exactly (key, label or synonym), else itself. */
function roleIdentity(role: string): string {
  const folded = foldRole(role);
  if (OWN_BADGE_TITLES.has(folded)) return folded;
  const def = CLUB_ROLES.find((d) => [d.key, d.label, ...d.synonyms].some((s) => foldRole(s) === folded));
  return def ? `club:${def.key}` : folded;
}

/**
 * Each role once (#262): a repeated role ("Membre du comité" twice) and the other names of a standard
 * role ("Treasurer" next to "Trésorier") keep their first stored spelling. Whole names only:
 * "Vice-Président" stays a role of its own.
 */
export function uniqueRoles(roles: string[] | string | undefined | null): string[] {
  const seen = new Set<string>();
  return normalizeRoles(roles).filter((role) => {
    const identity = roleIdentity(role);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

/**
 * French name of a stored role ("Member" → "Membre", "Admin" → "Administrateur"). Only whole standard
 * names and synonyms are translated; a specialty ("Vice-Président", "WebMaster") is printed as stored.
 */
export function roleLabel(role: string): string {
  const folded = foldRole(role);
  if (OWN_BADGE_TITLES.has(folded)) return role.trim();
  const def = CLUB_ROLES.find((d) => [d.key, d.label, ...d.synonyms].some((s) => foldRole(s) === folded));
  return def ? def.label : role.trim();
}

/** Roles of a member as one French line ("Capitaine de Route, Membre"); "Membre" when none is stored. */
export function rolesLabel(roles: string[] | string | undefined | null): string {
  const labels = uniqueRoles(roles).map(roleLabel);
  return labels.length > 0 ? labels.join(', ') : 'Membre';
}

/**
 * French name of a member's most important role (see roleRank), for a one-line identity badge
 * ("Admin", "WebMaster", "Member" → "Administrateur"); "Membre" when none is stored.
 */
export function primaryRoleLabel(roles: string[] | string | undefined | null): string {
  const [first] = [...uniqueRoles(roles)].sort((a, b) => roleRank(a) - roleRank(b));
  return first ? roleLabel(first) : 'Membre';
}

/** Whole-name match of a stored role against a standard role (key, label or synonym): "Membre du comité" is not "Membre". */
function namesStandardRole(role: string, def: RoleDefinition): boolean {
  const folded = foldRole(role);
  return [def.key, def.label, ...def.synonyms].some((s) => foldRole(s) === folded);
}

/**
 * Checks if a member has a specific role by key or synonym (case and accent insensitive, whole names only).
 */
export function hasClubRole(roles: string[] | string | undefined | null, roleKey: string): boolean {
  const normalized = normalizeRoles(roles);
  const def = CLUB_ROLES.find((r) => r.key === roleKey);

  if (def) {
    return normalized.some((r) => namesStandardRole(r, def));
  }

  // Fallback direct check
  const targetLower = roleKey.toLowerCase();
  return normalized.some((r) => r.toLowerCase() === targetLower);
}

/** Titles outside CLUB_ROLES that also have every admin right (club decision, December 2026). */
const EXTRA_ADMIN_TITLES = ['Vice-Président', 'Vice-Présidente'];

/**
 * Checks if a role is an admin role: its whole name, label or synonym, or an extra admin title. A role
 * that only contains one ("Aide administratif") has no more rights than the sections ticked for it on
 * /admin/acces.
 */
export function isAdminRole(role: string): boolean {
  if (!role) return false;
  // An older import may hold two titles in one role ("Admin / WebMaster"): each is read on its own.
  const titles = role.split(/[/,;+&]/).map(foldRole).filter(Boolean);
  const adminTitles = CLUB_ROLES.filter((r) => r.isAdmin).flatMap((def) => [def.key, def.label, ...def.synonyms]);
  return [...adminTitles, ...EXTRA_ADMIN_TITLES].some((name) => titles.includes(foldRole(name)));
}

/**
 * Checks if a user has admin privileges based on roles, email, or stored member session data.
 */
export function checkIsAdmin(
  user:
    | User
    | { role?: string[] | string | null; email?: string | null; isAdmin?: boolean }
    | null
    | undefined
): boolean {
  if (!user) {
    return false;
  }

  // Flag computed server-side at login and carried by the signed session.
  if ('isAdmin' in user && user.isAdmin === true) {
    return true;
  }

  const userRoles = normalizeRoles(user.role);
  if (userRoles.some((role) => isAdminRole(role))) {
    return true;
  }

  if (
    user.email &&
    getAdminEmails().includes(user.email.trim().toLowerCase())
  ) {
    return true;
  }

  return false;
}

/**
 * Checks if a role matches any of the standard club roles.
 */
export function isStandardClubRole(role: string): boolean {
  return CLUB_ROLES.some((def) => namesStandardRole(role, def));
}

/**
 * Toggles a standard role on or off while maintaining clean arrays and eliminating duplicate synonyms.
 */
export function toggleClubRole(
  currentRoles: string[] | string | undefined | null,
  roleKey: string,
  enable: boolean
): string[] {
  const normalized = normalizeRoles(currentRoles);
  const def = CLUB_ROLES.find((r) => r.key === roleKey);
  if (!def) return normalized;

  // Filter out this role and any of its synonyms
  const filtered = normalized.filter((r) => !namesStandardRole(r, def));

  if (enable) {
    return [...filtered, def.key];
  }

  return filtered;
}

/**
 * Extracts non-standard / specialized roles (e.g. Traceur, Resp. Calendrier, Resp. maillots, Vice-Président).
 */
export function extractCustomRoles(roles: string[] | string | undefined | null): string[] {
  // One chip per role, even when the stored list repeats it (#262).
  return uniqueRoles(roles).filter((r) => !isStandardClubRole(r));
}

/** Rank of a role that matches no known title: listed after every known one. */
const OTHER_ROLE_RANK = 7;

/**
 * Importance of one role for display order, lower = more important:
 * Président, Vice-Président, Trésorier, Secrétaire, Admin / WebMaster, Capitaine de route,
 * Membre du comité, then any other role (Traceur, Resp. …).
 */
export function roleRank(role: string): number {
  const folded = foldRole(role);
  if (folded.startsWith('vice')) return 1;
  if (folded.includes('president')) return 0;
  if (folded.includes('tresorier') || folded.includes('treasurer')) return 2;
  if (folded.includes('secretaire') || folded.includes('secretary')) return 3;
  if (folded.includes('admin') || folded.includes('webmaster')) return 4;
  if (folded.includes('capitaine') || folded.includes('captain')) return 5;
  if (folded.includes('comite')) return 6;
  return OTHER_ROLE_RANK;
}

/** Importance of a member's best role (see roleRank); a member with no role goes last. */
export function memberRoleRank(roles: string[] | string | undefined | null): number {
  const ranks = normalizeRoles(roles).map(roleRank);
  return ranks.length > 0 ? Math.min(...ranks) : OTHER_ROLE_RANK + 1;
}

/**
 * Members by role importance. Same-rank members keep their incoming order
 * (getMembers returns them by name), so the sort is stable and the input is not mutated.
 */
export function sortMembersByRole<T extends { role?: string[] | string | null }>(members: T[]): T[] {
  return members
    .map((member, index) => ({ member, index, rank: memberRoleRank(member.role) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ member }) => member);
}

/**
 * Suggested specialty / custom roles often used in the club.
 */
export const SUGGESTED_SPECIALTIES = [
  'Traceur',
  'Resp. Calendrier',
  'Resp. maillots',
  'Vice-Président',
  'Effectif Comité',
  'Resp. section VTT',
  'Sécurité',
];
