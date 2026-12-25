/**
 * The first lock of « Le Brevet » (docs/brevet.md). The practice shows the club's real screens with invented
 * data, so the server actions those screens call must not leave the browser there.
 *
 * Every client component of a member screen wraps its action once, at module level:
 *
 *   const sendMessage = viaPractice('sendMessageAction', () => sendMessageAction);
 *
 * On every normal page the wrapper calls the real action, unchanged. A practice page replaces them all at once
 * with `setPractice(...)`, before it draws the first screen; it is only left by loading another page.
 *
 * The action is read lazily (`() => action`), so a test that mocks part of a module still imports the component.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- an action of any shape
type AnyAction = (...args: any[]) => Promise<unknown>;

export type PracticeActions = Record<string, AnyAction>;

/** Thrown when a practice screen calls an action the practice does not know: never sent to the server. */
export class PracticeActionError extends Error {
  constructor(name: string) {
    super(`L’action « ${name} » ne fait pas partie de l’entraînement : rien n’a été envoyé.`);
    this.name = 'PracticeActionError';
  }
}

let practice: PracticeActions | null = null;

/** Turns the practice on (its actions) or off (null, for tests). */
export function setPractice(actions: PracticeActions | null): void {
  practice = actions;
}

export const isPractising = (): boolean => practice !== null;

/** The action `name`, or its practice version while the practice is on. */
export function viaPractice<A extends AnyAction>(name: string, real: () => A): A {
  return ((...args: Parameters<A>) => {
    if (!practice) return real()(...args);
    const own = practice[name];
    return own ? own(...args) : Promise.reject(new PracticeActionError(name));
  }) as A;
}
