// What Next does when its server starts, before anything asks for a request store.
import 'next/dist/server/node-environment-baseline';
import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external';
import { buildClub, type Learner, type Tree } from '@/app/lib/practice-club/club';
import { openClub } from '@/app/lib/practice-club/store';
import { PRACTICE_COOKIE, PRACTICE_TAB_HEADER, signPass } from '@/app/lib/practice-club/token';

export const LEARNER: Learner = { id: 'sec-1', name: 'Julie Martin', role: ['Secrétaire'], email: null };
export const RUN = '7a1b2c3d-0000-4000-8000-000000000001';
const inHours = (n: number): number => Math.floor(Date.now() / 1000) + n * 3600;

export const passFor = (run = RUN, memberId = LEARNER.id, course = 'membres', hours = 1): string =>
  signPass({ run, memberId, course, exp: inHours(hours) });

/** Runs `work` as Next runs an action or a route: with the headers and the cookies of a request. */
export function asRequest<T>(headers: Record<string, string>, cookies: Record<string, string>, work: () => T): T {
  const store = {
    type: 'request',
    phase: 'render',
    headers: new Headers(headers),
    cookies: { get: (name: string) => (cookies[name] ? { name, value: cookies[name] } : undefined) },
  };
  return workUnitAsyncStorage.run(store as never, work);
}

/** Opens a club, then runs `work` in a tab that shows it. */
export async function inPractice<T>(work: () => Promise<T>, tree: Tree = buildClub({ now: new Date(), learner: LEARNER })): Promise<T> {
  openClub(RUN, LEARNER.id, tree);
  return asRequest({ [PRACTICE_TAB_HEADER]: RUN }, { [PRACTICE_COOKIE]: passFor() }, work);
}
