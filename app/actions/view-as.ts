'use server';

import { cookies, headers } from 'next/headers';
import { getEffectiveIdentity, isSessionAdmin, sessionIdentityFor } from '../lib/auth/session';
import { isOwnerEmail, type SessionUser } from '../lib/auth/session-token';
import {
  VIEW_AS_COOKIE_NAME,
  VIEW_AS_FLAG_COOKIE_NAME,
  VIEW_AS_MAX_AGE_SECONDS,
  signViewAsToken,
  type SimulationInfo,
  type ViewAsTarget,
} from '../lib/auth/view-as-token';
import { withSimulationWritesAllowed } from '../lib/auth/simulation-guard';
import { getMembers } from '../lib/firebase/members';
import { getAdminAuth } from '../lib/firebase/admin';
import { isPractising } from '../lib/practice-club/mode';
import { recordActivity, type RecordActivityInput } from '../lib/logging/activityLogger';
import { extractClientIp } from '../lib/logging/ipAnonymizer';
import { rolesLabel } from '../constants/roles';

/**
 * « Voir en tant que… » (spec: docs/admin-rbac.md, « Simulation »). Every action here authorises against the REAL
 * signed-in user (ccb_session), never the simulated one: only an admin starts a simulation, anyone may end their own.
 */

export type ViewAsInput = { kind: 'member'; memberId: string } | { kind: 'visitor' };

export interface ViewAsCandidate {
  id: string;
  name: string;
  roles: string;
}

export interface ViewAsState {
  kind: 'member' | 'visitor';
  targetName: string | null;
  targetRoles: string | null;
  byName: string;
  /** Epoch ms when the simulation started. */
  startedAt: number;
}

const NOT_ADMIN = 'Accès refusé. Seul un administrateur peut voir le site en tant qu’un autre membre.';

function auditUser(real: SessionUser): RecordActivityInput['user'] {
  return {
    isAuthenticated: true,
    userId: real.id,
    userName: real.name,
    userEmail: real.email,
    role: real.role,
  };
}

async function logSimulation(
  action: 'admin:view_as_start' | 'admin:view_as_stop',
  title: string,
  real: SessionUser,
  metadata: Record<string, unknown>
): Promise<void> {
  const ip = extractClientIp(await headers());
  // The simulation's own audit line is the one write allowed while simulating.
  await withSimulationWritesAllowed(() =>
    recordActivity({
      category: 'admin',
      action,
      title,
      severity: 'info',
      user: auditUser(real),
      context: { path: '/admin/acces', ip },
      metadata,
    })
  ).catch(() => {});
}

function describeSimulation(simulation: SimulationInfo): string {
  return simulation.kind === 'visitor' ? 'visiteur non connecté' : (simulation.target?.name ?? 'un membre');
}

/** Admin-only: the members an admin may view the site as (everyone but themself and the site owner). */
export async function getViewAsCandidatesAction(): Promise<
  { success: true; members: ViewAsCandidate[] } | { success: false; error: string }
> {
  const { real } = await getEffectiveIdentity();
  if (!isSessionAdmin(real)) return { success: false, error: NOT_ADMIN };
  try {
    const members = await getMembers();
    return {
      success: true,
      members: members
        .filter((m) => m.id !== real!.id && !isOwnerEmail(m.email))
        .map((m) => ({ id: m.id, name: m.name, roles: rolesLabel(m.role) || 'Membre' }))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    };
  } catch (error) {
    console.error('Error in getViewAsCandidatesAction:', error);
    return { success: false, error: 'Impossible de charger les membres.' };
  }
}

/**
 * Admin-only: starts viewing the site as a member (their current roles, as their own login would carry) or as a
 * visitor. Refuses the site owner (owner rights never transfer) and oneself. Logged in the activity journal.
 */
export async function startViewAsAction(
  input: ViewAsInput
): Promise<{ success: true; redirectTo: string } | { success: false; error: string }> {
  const { real, simulation: previous } = await getEffectiveIdentity();
  if (!real || !isSessionAdmin(real)) return { success: false, error: NOT_ADMIN };
  if (isPractising()) return { success: false, error: 'Pendant un entraînement, le site reste le vôtre : ce bouton attend le vrai back-office.' };

  let target: ViewAsTarget;
  if (input?.kind === 'visitor') {
    target = { kind: 'visitor' };
  } else if (input?.kind === 'member' && typeof input.memberId === 'string' && input.memberId) {
    if (input.memberId === real.id) return { success: false, error: 'Choisissez un autre membre que vous-même.' };
    let member;
    try {
      member = (await getMembers()).find((m) => m.id === input.memberId);
    } catch {
      return { success: false, error: 'Impossible de charger ce membre.' };
    }
    if (!member) return { success: false, error: 'Membre introuvable.' };
    if (isOwnerEmail(member.email)) {
      return { success: false, error: 'Le compte du propriétaire du site ne peut pas être simulé.' };
    }
    const authUid = (member as { authUid?: string }).authUid;
    if (authUid) {
      try {
        const authUser = await getAdminAuth().getUser(authUid);
        if (isOwnerEmail(authUser.email)) {
          return { success: false, error: 'Le compte du propriétaire du site ne peut pas être simulé.' };
        }
      } catch {
        // Fail closed when verifying a linked Auth account fails: never risk simulating the owner.
        return { success: false, error: 'Impossible de vérifier ce compte pour le moment.' };
      }
    }
    target = { kind: 'member', identity: sessionIdentityFor(member) };
  } else {
    return { success: false, error: 'Choix invalide.' };
  }

  const startedAt = Math.floor(Date.now() / 1000);
  const token = await signViewAsToken({ by: real.id, target, startedAt });
  const store = await cookies();
  const options = {
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: VIEW_AS_MAX_AGE_SECONDS,
  };
  store.set(VIEW_AS_COOKIE_NAME, token, { ...options, httpOnly: true });
  // Hint only (never trusted): lets the browser show the banner without asking the server on every page.
  store.set(VIEW_AS_FLAG_COOKIE_NAME, '1', { ...options, httpOnly: false });

  const label = target.kind === 'visitor' ? 'visiteur non connecté' : target.identity.name;
  await logSimulation('admin:view_as_start', `Simulation démarrée : ${real.name} voit le site en tant que ${label}`, real, {
    kind: target.kind,
    ...(target.kind === 'member'
      ? { targetId: target.identity.id, targetName: target.identity.name, targetRoles: target.identity.role }
      : {}),
    ...(previous ? { replaces: describeSimulation(previous) } : {}),
  });

  // Members start on the back office (proxy.ts then answers as it would for them); visitors on the home page.
  return { success: true, redirectTo: target.kind === 'visitor' ? '/' : '/admin' };
}

/** Ends the simulation of this browser. Always allowed (it only removes cookies); logged when one was running. */
export async function stopViewAsAction(): Promise<{ success: true; redirectTo: string }> {
  const { real, simulation } = await getEffectiveIdentity();
  const store = await cookies();
  store.delete(VIEW_AS_COOKIE_NAME);
  store.delete(VIEW_AS_FLAG_COOKIE_NAME);
  if (real && simulation) {
    const seconds = Math.max(0, Math.floor(Date.now() / 1000) - simulation.startedAt);
    await logSimulation(
      'admin:view_as_stop',
      `Simulation terminée : ${real.name} ne voit plus le site en tant que ${describeSimulation(simulation)}`,
      real,
      {
        kind: simulation.kind,
        ...(simulation.target ? { targetId: simulation.target.id, targetName: simulation.target.name } : {}),
        durationSeconds: seconds,
      }
    );
  }
  return { success: true, redirectTo: '/admin/acces' };
}

/** Banner state: the running simulation when the server honours it, else null (a stale hint cookie is cleared). */
export async function getViewAsStateAction(): Promise<ViewAsState | null> {
  const { simulation } = await getEffectiveIdentity();
  if (!simulation) {
    const store = await cookies();
    if (store.get(VIEW_AS_FLAG_COOKIE_NAME)) store.delete(VIEW_AS_FLAG_COOKIE_NAME);
    return null;
  }
  return {
    kind: simulation.kind,
    targetName: simulation.target?.name ?? null,
    targetRoles: simulation.target ? rolesLabel(simulation.target.role) || 'Membre' : null,
    byName: simulation.by.name,
    startedAt: simulation.startedAt * 1000,
  };
}
