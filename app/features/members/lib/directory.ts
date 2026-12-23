import type { Member } from '@/app/types';
import type { GroupSettings } from '@/app/constants/groups';
import { canonicalGroup } from '@/app/lib/groupLabels';
import { memberNameParts } from '@/app/lib/member-name';
import { foldRole, roleLabel, roleRank, uniqueRoles } from '@/app/constants/roles';

/** The three sections of the public directory, in reading order. */
export type DirectorySection = 'bureau' | 'capitaines' | 'responsables';

export interface MembersDirectory {
  bureau: Member[];
  capitaines: Member[];
  responsables: Member[];
}

/** Roles that only say someone is a member: never printed, never enough to be listed. */
const PLAIN_MEMBERSHIP = new Set(['member', 'membre']);

const BUREAU_PATTERN = /president|vice|tresorier|treasurer|secretaire|secretary/;
const CAPTAIN_PATTERN = /capitaine|captain/;

/** Role badges of a member: each role once (#262), without the plain membership. */
export function badgeRoles(roles: string[] | string | undefined | null): string[] {
  return uniqueRoles(roles).filter((r) => !PLAIN_MEMBERSHIP.has(foldRole(r)));
}

/**
 * Roles of a member in the order they are printed, as French labels. The post that puts the member
 * in their section comes first (a captain who is also a site admin reads "Capitaine de Route"
 * first); then the most important roles (président before admin before capitaine). Among the other
 * posts, a club specialty (WebMaster, Resp. maillots) comes before the plain site access "Admin".
 */
export function orderedRoleLabels(
  roles: string[] | string | undefined | null,
  section?: DirectorySection | null
): string[] {
  const sectionFirst = (role: string): number => {
    if (section === 'bureau') return isBureauRole(role) ? 0 : 1;
    if (section === 'capitaines') return isCaptainRole(role) ? 0 : 1;
    if (section === 'responsables') return isSiteAdminRole(role) ? 1 : 0;
    return 0;
  };
  return badgeRoles(roles)
    .map((role, index) => ({ role, index, first: sectionFirst(role), rank: roleRank(role) }))
    .sort((a, b) => a.first - b.first || a.rank - b.rank || a.index - b.index)
    .map(({ role }) => roleLabel(role));
}

/** The website access role ("Admin", "Administrateur"), not a post in the club. */
function isSiteAdminRole(role: string): boolean {
  return /^(admin|administrateur)$/.test(foldRole(role));
}

export function isBureauRole(role: string): boolean {
  return BUREAU_PATTERN.test(foldRole(role));
}

export function isCaptainRole(role: string): boolean {
  return CAPTAIN_PATTERN.test(foldRole(role));
}

/** Section a member is printed in: the bureau wins over the road captains, who win over the rest. */
export function directorySection(member: Pick<Member, 'role'>): DirectorySection | null {
  const roles = badgeRoles(member.role);
  if (roles.length === 0) return null;
  if (roles.some(isBureauRole)) return 'bureau';
  if (roles.some(isCaptainRole)) return 'capitaines';
  return 'responsables';
}

/**
 * Splits the members who hold a role into the three sections of the directory. Each member is
 * printed once, in their highest section; the incoming order (already sorted by role) is kept.
 */
export function groupDirectory(members: Member[]): MembersDirectory {
  const directory: MembersDirectory = { bureau: [], capitaines: [], responsables: [] };
  for (const member of members) {
    const section = directorySection(member);
    if (section) directory[section].push(member);
  }
  return directory;
}

/** 1–2 uppercase initials of a name ("Dany Niset" → "DN"). */
export function getInitials(name: string): string {
  if (!name) return 'CC';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Deterministic patch of the territory printed behind a member's monogram. */
export function getSheetFocus(name: string): { x: number; y: number } {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  const h = Math.abs(hash);
  return { x: 30 + (h % 40), y: 30 + (Math.floor(h / 40) % 40) };
}

/** A real portrait URL, not an empty value or a placeholder/default avatar. */
export function isValidPhotoUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (
    !trimmed ||
    trimmed.includes('placehold.co') ||
    trimmed.includes('via.placeholder') ||
    trimmed.includes('placeholder') ||
    trimmed.includes('default-avatar') ||
    trimmed === 'null' ||
    trimmed === 'undefined'
  ) {
    return false;
  }
  return true;
}

/**
 * First names of the road captains who ride in `group`, for the public page of the club: the members
 * who hold the captain role and whose preferred group is this one. A captain without a preferred
 * group is on the members' page only.
 */
export function groupCaptains(
  members: readonly Pick<Member, 'name' | 'firstName' | 'lastName' | 'role' | 'preferredGroup'>[],
  group: string,
  settings: GroupSettings
): string[] {
  const wanted = canonicalGroup(group, settings);
  return members
    .filter(
      (m) =>
        m.preferredGroup &&
        canonicalGroup(m.preferredGroup, settings) === wanted &&
        badgeRoles(m.role).some(isCaptainRole)
    )
    .map((m) => memberNameParts(m).firstName)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'fr'));
}
