import { fireEvent } from '@testing-library/react';

/**
 * Test helpers for the app's `Select` (app/components/ui/Select.tsx), the searchable combobox that
 * replaces every native `<select>`. The trigger carries the chosen value in `data-value`, each
 * option in the open list carries its own.
 */

/** The list a trigger opens (null when closed). */
const listOf = (trigger: HTMLElement): HTMLElement | null => {
  const id = trigger.getAttribute('aria-controls');
  return id ? document.getElementById(id) : null;
};

/** Value currently chosen in a Select ('' when none). */
export function selectValue(trigger: HTMLElement): string {
  return trigger.getAttribute('data-value') ?? '';
}

/** Open a Select and click the option holding `value`. */
export function pick(trigger: HTMLElement, value: string): void {
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
  const list = listOf(trigger);
  if (!list) throw new Error('The select did not open');
  const option = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]')).find(
    (o) => o.getAttribute('data-value') === value
  );
  if (!option) {
    const offered = Array.from(list.querySelectorAll('[role="option"]')).map((o) => o.getAttribute('data-value'));
    throw new Error(`No option "${value}" in the select (offered: ${JSON.stringify(offered)})`);
  }
  fireEvent.click(option);
}

/** Open a Select, read its options as {value, label}, close it again. */
export function selectOptions(trigger: HTMLElement): { value: string; label: string }[] {
  const wasOpen = trigger.getAttribute('aria-expanded') === 'true';
  if (!wasOpen) fireEvent.click(trigger);
  const list = listOf(trigger);
  const options = Array.from(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? []).map((o) => ({
    value: o.getAttribute('data-value') ?? '',
    label: (o.textContent ?? '').trim(),
  }));
  if (!wasOpen) fireEvent.click(trigger);
  return options;
}
