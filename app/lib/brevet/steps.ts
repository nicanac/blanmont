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
export interface Target {
  css?: string;
  /** Accessible name: text, `aria-label`, or label of a field. The best match wins: same, then starts with, then contains. */
  name?: string | RegExp | ((c: StepContext) => string);
  /** Limits `name` to these elements. */
  among?: string;
  /** Only opens the way to the next target of the list (the menu of a phone). */
  opens?: boolean;
}
/** Several ways to the same thing, the first one on the page is used: a menu on a computer, another one on a phone. */
export type Targets = Target | Target[];

export interface StepContext {
  world: World;
  /** The data when the mission started. */
  mission: World;
  /** The data when the step started. */
  before: World;
  /** Screen on show, without its query: `/calendrier`. */
  path: string;
  query: URLSearchParams;
  /** Downloads and links out since the step started. */
  left: readonly Outgoing[];
  /** True when this is on the page now. */
  sees: (target: Targets) => boolean;
  /** The club's own name of a group, chosen by the administrators: 'B' → « GR2 ». */
  group: (code: string) => string;
  /** The name the poll gives a group choice: 'B+' → « GR2+ ». */
  choice: (key: string) => string;
}

export type Text = string | ((c: StepContext) => string);

export type Action =
  | { do: 'click'; on: Targets; until?: (c: StepContext) => boolean }
  | { do: 'type'; on: Targets; label: string; value: Text; /** The field already holds something else. */ replace?: boolean; until?: (c: StepContext) => boolean }
  | { do: 'pick'; on: Targets; label: string; option: Text; until?: (c: StepContext) => boolean }
  /** Nothing to do there: only something to look at. */
  | { do: 'look'; on: Targets };

/** Something that happens in the practice club while the learner works: the captain scans, a friend answers. */
export interface Scene {
  when: (c: StepContext) => boolean;
  /** Milliseconds after `when` became true. */
  after: number;
  play: (world: World) => World;
  /** Shown in the corner, as the other person's side of it. */
  notice: { who: string; text: Text };
}

export interface Step {
  id: string;
  title: Text;
  text: Text;
  /** The same step on a phone, when the way is different. */
  phoneText?: Text;
  /** What is behind it: a rule, a habit of the club, a mistake to avoid. */
  why?: string;
  actions?: Action[];
  /** Absent: a step to look at, with « Continuer ». The first target of `actions` is lit. */
  done?: (c: StepContext) => boolean;
  /** Where the step happens, to bring back a person who left. */
  at?: Text;
  scene?: Scene;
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
export interface Mission extends MissionCard {
  /** Address where the mission starts. */
  start: string;
  intro: string;
  steps: Step[];
  questions: Question[];
  /** What to remember, three lines at most. */
  keep: string[];
  /** Changes the club before the mission starts. */
  stage?: (world: World) => World;
}

export const textOf = (text: Text, c: StepContext): string => (typeof text === 'function' ? text(c) : text);

/* Ways to say where */

export const BUTTONS = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="option"], label, summary';
const NAV = 'nav[aria-label="Navigation principale"]';

export const button = (name: Target['name'], among = BUTTONS): Target => ({ name, among });
export const css = (selector: string, name?: Target['name']): Target => ({ css: selector, name });
export const inMain = (name: Target['name'], among = 'main button, main a[href]'): Target => ({ name, among });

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

export const click = (on: Targets, until?: (c: StepContext) => boolean): Action => ({ do: 'click', on, ...(until && { until }) });
export const look = (on: Targets): Action => ({ do: 'look', on });
export const type = (on: Targets, label: string, value: Text, replace = false): Action => ({ do: 'type', on, label, value, replace });
export const pick = (on: Targets, label: string, option: Text): Action => ({ do: 'pick', on, label, option });
export const goTo = (path: string, on: Targets): Action => click(on, (c) => c.path === path);

/** The slots of the practice weekend: the season decides them. */
export const slotsOf = (world: World): PollSlotInfo[] => offeredPollSlots(world.saturday);
