/**
 * The options of a choice list, with the stored value added when it is not one of them (older or
 * imported records), so that the list shows what is really saved instead of an empty choice.
 */
export function withStoredValue(options: readonly string[], stored: string): string[] {
  return stored && !options.includes(stored) ? [...options, stored] : [...options];
}
