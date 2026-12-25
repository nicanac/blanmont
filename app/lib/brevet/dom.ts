/**
 * Finds on the page what a step talks about, and does it for the person when they ask to be shown. Browser only.
 */
import type { Action, StepContext, Target, Targets } from './steps';
import { textOf } from './steps';
import type { World } from './world';

const CLICKABLE =
  'button, a[href], input, select, textarea, summary, label, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="radio"], [role="checkbox"]';

const plain = (text: string): string =>
  text
    .replaceAll('’', "'")
    .replace(/[\s\u00a0\u202f]+/g, ' ')
    .trim()
    .toLowerCase();

/** The name a screen reader would say, close enough. */
export function nameOf(el: Element): string {
  const aria = el.getAttribute('aria-label');
  if (aria) return aria;
  const labels = (el as HTMLInputElement).labels;
  if (labels?.length) return labels[0].textContent ?? '';
  return el.textContent ?? '';
}

const isShown = (el: Element): boolean => {
  const box = el.getBoundingClientRect();
  // The content of a folded <details> keeps its size: only the browser knows that it is hidden.
  return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden' && (el.checkVisibility?.() ?? true);
};

/** A checkbox or a radio is often drawn by its label: that is what the person sees. */
export function shownPart(el: Element): Element | null {
  const label = el.closest('label') ?? (el as HTMLInputElement).labels?.[0] ?? null;
  if (label && isShown(label) && el.matches('input[type="checkbox"], input[type="radio"], input[type="file"]')) return label;
  const box = el.getBoundingClientRect();
  if (isShown(el) && (box.width > 4 || box.height > 4)) return el;
  return label && isShown(label) ? label : null;
}

const ofCoach = (el: Element): boolean => Boolean(el.closest('[data-brevet-coach]'));

/** An open window hides the page behind it: only what is inside can be used. */
function scope(): ParentNode {
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"], dialog[open]')).filter((el) => !ofCoach(el) && isShown(el));
  return dialogs.at(-1) ?? document;
}

function match(el: Element, name: string | RegExp): number {
  const said = nameOf(el).replace(/\s+/g, ' ').trim();
  if (name instanceof RegExp) return name.test(said) ? 3 : 0;
  const [have, want] = [plain(said), plain(name)];
  if (have === want) return 3;
  if (have.startsWith(want)) return 2;
  return have.includes(want) ? 1 : 0;
}

export function findOne<W>({ css, name: named, among }: Target<W>, c?: StepContext<W>): Element | null {
  const name = typeof named === 'function' ? (c ? named(c) : undefined) : named;
  const root = scope();
  const wanted = css ?? among ?? CLICKABLE;
  const found = Array.from(root.querySelectorAll(wanted));
  if (root instanceof Element && root.matches(wanted)) found.unshift(root);
  const list = found.filter((el) => !ofCoach(el) && shownPart(el));
  if (name === undefined) return list[0] ?? null;
  let best: Element | null = null;
  let points = 0;
  for (const el of list) {
    const p = match(el, name);
    if (p > points) [best, points] = [el, p];
  }
  return best;
}

export interface Found {
  el: Element;
  /** Only opens the way: the real target comes after. */
  opens: boolean;
}

export function findTarget<W>(targets: Targets<W>, c?: StepContext<W>): Found | null {
  for (const target of Array.isArray(targets) ? targets : [targets]) {
    const el = findOne(target, c);
    if (el) return { el, opens: Boolean(target.opens) };
  }
  return null;
}

const isOn = (el: Element): boolean =>
  ['aria-selected', 'aria-pressed', 'aria-checked'].some((a) => el.getAttribute(a) === 'true') ||
  (el.getAttribute('aria-current') ?? 'false') !== 'false';

/** A field the person filled their own way counts as done, for the step it belongs to. */
export const markTouched = (event: Event): void => {
  const el = event.target;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    el.dataset.brevetTouched = '1';
  }
};
export const forgetTouched = (): void =>
  document.querySelectorAll<HTMLElement>('[data-brevet-touched]').forEach((el) => delete el.dataset.brevetTouched);

/** Is this part of the step done already? A field counts as soon as the person wrote something of their own. */
const isEditor = (el: Element): el is HTMLElement => el.getAttribute('contenteditable') === 'true';

export function isSatisfied<W>(action: Action<W>, el: Element, c: StepContext<W>): boolean {
  if (action.do === 'look') return false;
  if (action.until?.(c)) return true;
  switch (action.do) {
    case 'click': {
      // A button that cannot be used now is not the next thing to do.
      if ((el as HTMLButtonElement).disabled) return true;
      if (action.until) return false;
      if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return el.checked;
      return isOn(el);
    }
    case 'type': {
      // The text editor of an article is not a field.
      const value = isEditor(el) ? (el.textContent ?? '') : (el as HTMLInputElement).value;
      return action.replace
        ? plain(value) === plain(textOf(action.value, c)) || Boolean((el as HTMLElement).dataset.brevetTouched)
        : value.trim() !== '';
    }
    case 'pick':
      if (isCombobox(el)) return plain(el.textContent ?? '').includes(plain(textOf(action.option, c)));
      return (
        plain((el as HTMLSelectElement).selectedOptions[0]?.textContent ?? '').includes(plain(textOf(action.option, c))) ||
        Boolean((el as HTMLElement).dataset.brevetTouched)
      );
  }
}

export interface Current<W = World> {
  action: Action<W>;
  el: Element;
  opens: boolean;
}

/** The site's own drop-down list (ui/Select): a button, and its options in a list once it is open. */
const isCombobox = (el: Element): boolean => el.getAttribute('role') === 'combobox';
function optionOf(el: Element, wanted: string): Element | null {
  const list = el.getAttribute('aria-expanded') === 'true' && document.getElementById(`${el.id}-list`);
  if (!list) return null;
  const options = Array.from(list.querySelectorAll('[role="option"]'));
  const text = (o: Element): string => plain(o.textContent ?? '');
  return options.find((o) => text(o) === plain(wanted)) ?? options.find((o) => text(o).includes(plain(wanted))) ?? null;
}

/** What to do now: the first action whose target is on the page and that is not done. */
export function currentAction<W>(actions: Action<W>[] | undefined, c: StepContext<W>): Current<W> | null {
  for (const action of actions ?? []) {
    if (action.do !== 'look' && action.until?.(c)) continue;
    const found = findTarget(action.on, c);
    if (!found || (!found.opens && isSatisfied(action, found.el, c))) continue;
    if (action.do === 'pick' && !found.opens && isCombobox(found.el)) {
      return { action, el: optionOf(found.el, textOf(action.option, c)) ?? found.el, opens: true };
    }
    return { action, ...found };
  }
  return null;
}

/* Doing it */

function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  let proto: object = HTMLInputElement.prototype;
  if (el instanceof HTMLSelectElement) proto = HTMLSelectElement.prototype;
  else if (el instanceof HTMLTextAreaElement) proto = HTMLTextAreaElement.prototype;
  // React listens to the native setter: assigning `value` alone is not seen.
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Does one action the way a hand would: `speed` 1 is slow enough to follow, 0 is for the tests. */
export async function perform<W>({ action, el, opens }: Current<W>, c: StepContext<W>, speed: number): Promise<void> {
  if (action.do === 'look') return;
  if (opens || action.do === 'click') {
    (el as HTMLElement).focus?.({ preventScroll: true });
    // The stars (PeekRating) listen to the pointer and to the keyboard, not to « click ».
    if (el.matches('button[role="radio"]')) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    else (el as HTMLElement).click();
    return;
  }
  (el as HTMLElement).focus({ preventScroll: true });
  (el as HTMLElement).dataset.brevetTouched = '1';
  if (action.do === 'pick') {
    const select = el as HTMLSelectElement;
    const wanted = plain(textOf(action.option, c));
    const option = Array.from(select.options).find((o) => plain(o.textContent ?? '').includes(wanted));
    if (option) setValue(select, option.value);
    return;
  }
  const input = el as HTMLInputElement;
  const value = textOf(action.value, c);
  if (isEditor(el)) {
    el.textContent = value;
    el.dispatchEvent(new InputEvent('input', { bubbles: true }));
    return;
  }
  if (speed > 0 && value.length < 70 && /^(text|search|url|email|tel|password|textarea)$/.test(input.type)) {
    for (let i = 1; i <= value.length; i += 1) {
      setValue(input, value.slice(0, i));
      await wait(24 * speed);
    }
  } else setValue(input, value);
  await wait(30);
  // The remark of the poll is saved when its field is left.
  input.blur();
}
