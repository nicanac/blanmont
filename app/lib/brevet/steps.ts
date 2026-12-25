/**
 * A mission is a short list of steps done in the real screens. Each step says what to do, why, where (`actions`), and
 * how to recognise that it is done: from the practice data or from the page, never from « the person clicked Next ».
 *
 * In every text, `**label**` is a label exactly as the app shows it: tests/brevet/lessons.test.ts checks that each
 * one still exists in the code, so a renamed button breaks a test, not a lesson.
 */
import { offeredPollSlots, type PollSlotInfo } from '@/app/lib/poll-slots';
import type { MissionCard } from './catalogue';
import type { Outgoing } from './practice';
import type { World } from './world';

/** Something on the page, found the way a person finds it: its visible name, or its id for a field. */
export interface Target<W = World> {
  css?: string;
  /** Accessible name: text, `aria-label`, or label of a field. The best match wins: same, then starts with, then contains. */
  name?: string | RegExp | ((c: StepContext<W>) => string);
  /** Limits `name` to these elements. */
  among?: string;
  /** Only opens the way to the next target of the list (the menu of a phone). */
  opens?: boolean;
}
/** Several ways to the same thing, the first one on the page is used: a menu on a computer, another one on a phone. */
export type Targets<W = World> = Target<W> | Target<W>[];

/** `W` is the club the mission works on: the browser's own (members), the server's (committee). */
export interface StepContext<W = World> {
  world: W;
  /** The data when the mission started. */
  mission: W;
  /** The data when the step started. */
  before: W;
  /** Screen on show, without its query: `/calendrier`. */
  path: string;
  query: URLSearchParams;
  /** Downloads and links out since the step started. */
  left: readonly Outgoing[];
  /** True when this is on the page now. */
  sees: (target: Targets<W>) => boolean;
  /** The club's own name of a group, chosen by the administrators: 'B' → « GR2 ». */
  group: (code: string) => string;
  /** The name the poll gives a group choice: 'B+' → « GR2+ ». */
  choice: (key: string) => string;
}

export type Text<W = World> = string | ((c: StepContext<W>) => string);

export type Action<W = World> =
  | { do: 'click'; on: Targets<W>; until?: (c: StepContext<W>) => boolean }
  | { do: 'type'; on: Targets<W>; label: string; value: Text<W>; /** The value as it is said, when the field wants another form of it (a date). */ says?: Text<W>; /** The field already holds something else. */ replace?: boolean; until?: (c: StepContext<W>) => boolean }
  | { do: 'pick'; on: Targets<W>; label: string; option: Text<W>; until?: (c: StepContext<W>) => boolean }
  /** Nothing to do there: only something to look at. */
  | { do: 'look'; on: Targets<W> };

/** Something that happens in the practice club while the learner works: the captain scans, a friend answers. */
export interface Scene<W = World> {
  when: (c: StepContext<W>) => boolean;
  /** Milliseconds after `when` became true. */
  after: number;
  play: (world: W) => W;
  /** Shown in the corner, as the other person's side of it. */
  notice: { who: string; text: Text<W> };
}

export interface Step<W = World> {
  id: string;
  title: Text<W>;
  text: Text<W>;
  /** The same step on a phone, when the way is different. */
  phoneText?: Text<W>;
  /** What is behind it: a rule, a habit of the club, a mistake to avoid. */
  why?: string;
  actions?: Action<W>[];
  /** Absent: a step to look at, with « Continuer ». The first target of `actions` is lit. */
  done?: (c: StepContext<W>) => boolean;
  /** Where the step happens, to bring back a person who left. */
  at?: Text<W>;
  scene?: Scene<W>;
}

export interface Question {
  id: string;
  ask: string;
  options: string[];
  answer: number;
  /** Shown after the answer, right or wrong. */
  because: string;
}

/** A lesson: the card of the catalogue, and what is done at this control. */
export interface Mission<W = World> extends MissionCard {
  /** Address where the mission starts. */
  start: string;
  intro: string;
  steps: Step<W>[];
  questions: Question[];
  /** What to remember, three lines at most. */
  keep: string[];
  /** Changes the club before the mission starts. */
  stage?: (world: W) => W;
}

export const textOf = <W>(text: Text<W>, c: StepContext<W>): string => (typeof text === 'function' ? text(c) : text);

/* Ways to say where */

export const BUTTONS = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="option"], label, summary';
const NAV = 'nav[aria-label="Navigation principale"]';

export const button = <W = World>(name: Target<W>['name'], among = BUTTONS): Target<W> => ({ name, among });
export const css = <W = World>(selector: string, name?: Target<W>['name']): Target<W> => ({ css: selector, name });
export const inMain = <W = World>(name: Target<W>['name'], among = 'main button, main a[href]'): Target<W> => ({ name, among });

/** An entry of the site menu: in the bar of a computer, in the drawer of a phone. */
export function menu(name: string): Target[] {
  return [
    { name, among: `${NAV} a[href], ${NAV} button` },
    { name: 'Ouvrir le menu principal', among: `${NAV} button`, opens: true },
  ];
}
/** An entry under « Le Club » (computer), or in the folded list of the drawer (phone). */
export function clubMenu(name: string): Target[] {
  return [
    { name, among: `${NAV} a[href]` },
    { name: 'Le Club', among: `${NAV} button`, opens: true },
    { name: 'Présentation, sécurité & vie du club', among: `${NAV} button`, opens: true },
    { name: 'Ouvrir le menu principal', among: `${NAV} button`, opens: true },
  ];
}
/** An entry of the person's own menu: behind the photo (computer), at the bottom of the drawer (phone). */
export function accountMenu(name: string): Target[] {
  return [
    { name, among: `${NAV} a[href]` },
    { name: 'Ouvrir le menu utilisateur', among: `${NAV} button`, opens: true },
    { name: 'Ouvrir le menu principal', among: `${NAV} button`, opens: true },
  ];
}

export const click = <W = World>(on: Targets<W>, until?: (c: StepContext<W>) => boolean): Action<W> => ({ do: 'click', on, ...(until && { until }) });
export const look = <W = World>(on: Targets<W>): Action<W> => ({ do: 'look', on });
export const type = <W = World>(on: Targets<W>, label: string, value: Text<W>, replace = false): Action<W> => ({ do: 'type', on, label, value, replace });
export const pick = <W = World>(on: Targets<W>, label: string, option: Text<W>): Action<W> => ({ do: 'pick', on, label, option });
export const goTo = <W = World>(path: string, on: Targets<W>): Action<W> => click<W>(on, (c) => c.path === path);

/** The slots of the practice weekend: the season decides them. */
export const slotsOf = (world: World): PollSlotInfo[] => offeredPollSlots(world.saturday);
