import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canOpenAdminPath } from '@/app/constants/admin-sections';
import { isSessionAdmin, isSessionOwner } from '@/app/lib/auth/session-token';
import { allowedAdminSections } from '@/app/lib/auth/admin-access';
import { getEffectiveIdentity } from '@/app/lib/auth/session';
import { getGroupSettings } from '@/app/lib/firebase/group-settings';
import { committeeStart, sceneOf } from '@/app/lib/comite/start';
import { buildClub, publicTree, type Tree } from '@/app/lib/practice-club/club';
import { clubOf, closeClub, openClub } from '@/app/lib/practice-club/store';
import { PRACTICE_ON_COOKIE } from '@/app/lib/practice-club/tab';
import { PRACTICE_COOKIE, PRACTICE_MAX_AGE_SECONDS, readPass, signPass } from '@/app/lib/practice-club/token';

const NO_STORE = { headers: { 'Cache-Control': 'private, no-store' } };
const refuse = (error: string, status: number): NextResponse => NextResponse.json({ error }, { ...NO_STORE, status });
const Id = z.string().regex(/^[a-z0-9-]{2,40}$/);
const StartSchema = z.object({ course: Id });
const SceneSchema = z.object({ step: Id });

/**
 * Opens an invented club for this officer and gives the browser the pass to it (docs/brevet.md). The officer keeps
 * their own rights: the practice opens the same sections as their real back office, no more.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const { effective: session, simulation } = await getEffectiveIdentity();
  if (!session) return refuse('Connectez-vous pour vous entraîner.', 401);
  if (simulation) return refuse('Quittez d’abord la simulation « Voir en tant que… ».', 409);
  const body = StartSchema.safeParse(await request.json().catch(() => null));
  const start = body.success ? committeeStart(body.data.course) : null;
  if (!start) return refuse('Cette étape n’existe pas.', 404);
  const access = { isAdmin: isSessionAdmin(session), isOwner: isSessionOwner(session), sections: await allowedAdminSections(session) };
  if (!canOpenAdminPath(access, start.opens)) return refuse('Vos droits n’ouvrent pas cette page de l’administration.', 403);

  const run = randomUUID();
  const club = buildClub({
    now: new Date(),
    learner: { id: session.id, name: session.name, role: session.role, email: session.email },
    groups: (await getGroupSettings()).groups,
  });
  openClub(run, session.id, start.stage ? start.stage(club) : club);
  const response = NextResponse.json({ run, start: start.path }, NO_STORE);
  const cookie = { path: '/', sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' };
  response.cookies.set(
    PRACTICE_COOKIE,
    signPass({ run, memberId: session.id, course: start.course, exp: Math.floor(Date.now() / 1000) + PRACTICE_MAX_AGE_SECONDS }),
    { ...cookie, httpOnly: true, maxAge: PRACTICE_MAX_AGE_SECONDS }
  );
  response.cookies.set(PRACTICE_ON_COOKIE, run, { ...cookie, maxAge: PRACTICE_MAX_AGE_SECONDS + 600 });
  return response;
}

/** What the coach looks at: the invented club, when it changed since the version it knows. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const pass = readPass(request.cookies.get(PRACTICE_COOKIE)?.value);
  const club = pass && pass.run === request.nextUrl.searchParams.get('run') ? clubOf(pass.run) : null;
  if (!pass || !club) return refuse('Cet entraînement est terminé.', 410);
  const version = club.version();
  if (request.nextUrl.searchParams.get('since') === String(version)) return new NextResponse(null, { status: 204, ...NO_STORE });
  return NextResponse.json({ course: pass.course, version, tree: publicTree(club) }, NO_STORE);
}

/** Another person of the club does something: a scene of the lesson, played by the server on the invented club. */
export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const pass = readPass(request.cookies.get(PRACTICE_COOKIE)?.value);
  const club = pass && clubOf(pass.run);
  if (!pass || !club) return refuse('Cet entraînement est terminé.', 410);
  const body = SceneSchema.safeParse(await request.json().catch(() => null));
  const scene = body.success ? sceneOf(pass.course, body.data.step) : undefined;
  if (!scene) return refuse('Cette étape n’existe pas.', 404);
  await club.ref().set(scene.play((await club.ref().once('value')).val() as Tree));
  return new NextResponse(null, { status: 204, ...NO_STORE });
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const pass = readPass(request.cookies.get(PRACTICE_COOKIE)?.value);
  if (pass) closeClub(pass.run);
  const response = new NextResponse(null, { status: 204, ...NO_STORE });
  response.cookies.set(PRACTICE_COOKIE, '', { path: '/', maxAge: 0 });
  response.cookies.set(PRACTICE_ON_COOKIE, '', { path: '/', maxAge: 0 });
  return response;
}
