import { describe, expect, it } from 'vitest';
import { cleanErrorText, describeError, isIgnoredError } from '@/app/lib/logging/error-text';

describe('cleanErrorText', () => {
  it('takes out addresses, query strings and long codes', () => {
    expect(cleanErrorText('No account for ana.b@club.be (ana@club.be)')).toBe('No account for [e-mail] ([e-mail])');
    expect(cleanErrorText('GET https://site.be/auth/action?oobCode=SECRET&x=1 failed')).toBe('GET https://site.be/auth/action failed');
    expect(cleanErrorText('fetch /api/x?token=abc')).toBe('fetch /api/x');
    expect(cleanErrorText(`bad token ${'a1'.repeat(20)}`)).toBe('bad token [code]');
  });

  it('leaves a French sentence alone, on one line, and cuts a long one', () => {
    expect(cleanErrorText('Vous avez déjà voté ?\n Réessayez dans 1 h / 2 h.')).toBe('Vous avez déjà voté ? Réessayez dans 1 h / 2 h.');
    expect(cleanErrorText('a '.repeat(400))).toHaveLength(300);
  });
});

describe('isIgnoredError', () => {
  it('ignores the noise of the browser, its extensions and a cancelled request', () => {
    for (const message of ['', 'ResizeObserver loop completed with undelivered notifications.', 'Script error.', 'aborted', 'The operation was aborted.', 'The user aborted a request.']) {
      expect(isIgnoredError(message), message).toBe(true);
    }
    expect(isIgnoredError('x is undefined', 'at f (chrome-extension://abc/a.js:1)')).toBe(true);
  });

  it('keeps what breaks a page', () => {
    for (const message of ['Failed to fetch', 'Loading chunk 12 failed.', "Cannot read properties of undefined (reading 'id')"]) {
      expect(isIgnoredError(message), message).toBe(false);
    }
  });
});

it('describeError keeps the message and the first lines of the stack', () => {
  const error = new TypeError('boom ana@club.be');
  error.stack = 'TypeError: boom\n  at a (https://s/_next/a.js?dpl=1:1:2)\n  at b\n  at c\n  at d\n  at e';
  expect(describeError(error)).toEqual({ message: 'TypeError: boom [e-mail]', stack: 'at a (https://s/_next/a.js) | at b | at c | at d' });
  expect(describeError('text')).toEqual({ message: 'text' });
});
