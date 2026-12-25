/**
 * Is this request part of a back-office practice? Asked by `getAdminDatabase()` and by everything that leaves the site
 * (mail, push, uploads, accounts), so that a practising officer works on an invented club held in memory while every
 * screen, action and API stays the real one (docs/brevet.md).
 *
 * A tab decides, not the browser: the pass is a cookie, so another tab may hold it too, but only a tab that shows the
 * practice club says so (header), and only a back-office page opened as a whole page enters it (proxy.ts). A tab of
 * the practice whose pass ran out is refused: it must never fall back on the real club.
 *
 * Read without `await` from the request store of Next. If a future version of Next moved it, this would answer
 * « no » while the pass is there: the guard on the real database (simulation-guard.ts), which reads the same headers through
 * the public API, then refuses the write. tests/practice-club/mode.test.ts watches both.
 */
import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external';
import { PRACTICE_COOKIE, PRACTICE_PAGE_HEADER, PRACTICE_TAB_HEADER, readPass, type PracticePass } from './token';

export const PRACTICE_OVER_MESSAGE = 'Cet entraînement est terminé. Revenez au Brevet du comité pour le reprendre.';

export class PracticeOverError extends Error {
  readonly code = 'PRACTICE_OVER';
  constructor() {
    super(PRACTICE_OVER_MESSAGE);
    this.name = 'PracticeOverError';
  }
}

interface Reader {
  header: (name: string) => string | null | undefined;
  cookie: (name: string) => string | undefined;
}

/** The pass of a practice request, null for any other. Throws for a practice tab without a valid pass. */
export function passOf({ header, cookie }: Reader): PracticePass | null {
  const tab = header(PRACTICE_TAB_HEADER);
  if (!tab && header(PRACTICE_PAGE_HEADER) !== '1') return null;
  const pass = readPass(cookie(PRACTICE_COOKIE));
  // The tab names its club: a pass renewed by another tab is not its own.
  if (tab && pass?.run !== tab) throw new PracticeOverError();
  return pass;
}

export function currentPass(): PracticePass | null {
  const store = workUnitAsyncStorage.getStore();
  if (store?.type !== 'request') return null;
  return passOf({ header: (name) => store.headers.get(name), cookie: (name) => store.cookies.get(name)?.value });
}

export const isPractising = (): boolean => currentPass() !== null;
