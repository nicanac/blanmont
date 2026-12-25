import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUserFromRequest } from '@/app/lib/auth/session';
import { SIMULATION_DRY_RUN_MESSAGE, isSimulationDryRunError } from '@/app/lib/auth/simulation-guard';
import { isEmptyProgress, parseProgress } from '@/app/lib/brevet/progress';
import { deleteBrevetProgress, getBrevetProgress, saveBrevetProgress } from '@/app/lib/firebase/brevet';

/** The parts are read one by one by `parseProgress`, which leaves out whatever is not a stamp or a card. */
const BodySchema = z.object({ progress: z.record(z.string(), z.unknown()) });
const MAX_BODY = 64 * 1024;
const NO_STORE = { headers: { 'Cache-Control': 'private, no-store' } };

const refuse = (error: string, status: number): NextResponse => NextResponse.json({ error }, { ...NO_STORE, status });

async function answer(request: NextRequest, run: (memberId: string) => Promise<NextResponse>): Promise<NextResponse> {
  const session = await getSessionUserFromRequest(request);
  if (!session) return refuse('Connectez-vous pour garder votre brevet.', 401);
  try {
    return await run(session.id);
  } catch (error) {
    if (isSimulationDryRunError(error)) return refuse(SIMULATION_DRY_RUN_MESSAGE, 409);
    console.error('Brevet progress failed:', error);
    return refuse('Votre brevet n’a pas pu être enregistré.', 500);
  }
}

/** The signed-in member's own progress: nobody else's can be read or written here (docs/brevet.md). */
export const GET = (request: NextRequest): Promise<NextResponse> =>
  answer(request, async (id) => NextResponse.json({ progress: await getBrevetProgress(id) }, NO_STORE));

export const PUT = (request: NextRequest): Promise<NextResponse> =>
  answer(request, async (id) => {
    const text = await request.text();
    if (text.length > MAX_BODY) return refuse('Demande trop longue.', 413);
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      // Refused below with the other malformed bodies.
    }
    const body = BodySchema.safeParse(json);
    if (!body.success) return refuse('Demande illisible.', 400);
    const incoming = parseProgress(body.data.progress);
    // Nothing done yet: no record for a member who only looked.
    if (isEmptyProgress(incoming)) return NextResponse.json({ progress: await getBrevetProgress(id) }, NO_STORE);
    return NextResponse.json({ progress: await saveBrevetProgress(id, incoming) }, NO_STORE);
  });

export const DELETE = (request: NextRequest): Promise<NextResponse> =>
  answer(request, async (id) => {
    await deleteBrevetProgress(id);
    return NextResponse.json({ progress: await getBrevetProgress(id) }, NO_STORE);
  });
