/**
 * What may be written in the journal about an error: its message, never an e-mail address, a code or a token that
 * happened to be in it. Pure, used by the browser and by the server.
 */

/** Noise of the browser itself or of an extension: no member sees anything. */
const IGNORED = /ResizeObserver loop|^Script error\.?$|^aborted$|^(The (user|operation)|signal is) .*aborted|^The play\(\) request was interrupted|(chrome|moz|safari(-web)?)-extension:\/\//i;

export const isIgnoredError = (message: string, stack = ''): boolean =>
  !message.trim() || IGNORED.test(message) || /(chrome|moz|safari(-web)?)-extension:\/\//i.test(stack);

/** `text` on one line, without addresses, query strings and long codes, cut at `max`. */
export function cleanErrorText(text: string, max = 300): string {
  const clean = text
    .replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, '[e-mail]')
    .replace(/(https?:\/\/[^\s?#"')]+|\/[^\s?#"')]*)[?#][^\s"')]*/g, '$1')
    .replace(/[\w-]{32,}/g, '[code]')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Message and first lines of the stack of anything that was thrown. */
export function describeError(error: unknown): { message: string; stack?: string } {
  const message = cleanErrorText(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  const lines = error instanceof Error ? (error.stack ?? '').split('\n').filter((l) => /^\s*at |@/.test(l)).slice(0, 4) : [];
  return { message, ...(lines.length > 0 ? { stack: cleanErrorText(lines.join(' | '), 600) } : {}) };
}
