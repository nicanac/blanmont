/**
 * Shared Playwright fixtures: import `test` and `expect` from here, not from @playwright/test.
 *
 * - A console guard: a `console.error` or an uncaught exception on any page of the test fails it
 *   (a hydration mismatch, a crashed component and a failed own request used to pass silently).
 * - `memberPage` / `adminPage` / `treasurerPage`: the test's page already signed in as a member, an admin or an officer.
 */
import { test as base, expect, type Page } from '@playwright/test';
import { SESSION_COOKIE_NAME, signSessionToken } from '../../app/lib/auth/session-token';
import { SITE_URL } from '../../app/constants/site';

/**
 * Console errors a test expects on purpose: `test.use({ allowedConsoleErrors: /one|another/ })`.
 * One RegExp, not a list: Playwright reads a two-item array handed to an option as « [value, options] ».
 */
const NOTHING_ALLOWED = /(?!)/;

interface Fixtures {
  allowedConsoleErrors: RegExp;
  consoleGuard: void;
  memberPage: Page;
  adminPage: Page;
  treasurerPage: Page;
}

const MEMBER = { id: 'e2e-member', email: 'membre.e2e@example.test', name: 'Membre E2E', role: ['Member'], isAdmin: false };
const ADMIN = { id: 'e2e-admin', email: 'admin.e2e@example.test', name: 'Admin E2E', role: ['Admin'], isAdmin: true };
const TREASURER = { id: 'e2e-tresorier', email: 'tresorier.e2e@example.test', name: 'Trésorier E2E', role: ['Trésorier'], isAdmin: false };

export const test = base.extend<Fixtures>({
  allowedConsoleErrors: [NOTHING_ALLOWED, { option: true }],

  consoleGuard: [
    async ({ context, baseURL, allowedConsoleErrors }, provide) => {
      const own = baseURL ? new URL(baseURL).origin : '';
      const problems: string[] = [];

      context.on('console', (msg) => {
        if (msg.type() !== 'error') return;
        const text = msg.text();
        const from = msg.location().url;
        // A third-party request that fails (map tiles, fonts, analytics) is not the site's bug and
        // depends on the network of whoever runs the suite; a failing request of our own is.
        if (/^Failed to load resource/.test(text) && from && !from.startsWith(own)) return;
        // /annee redirects to the canonical SITE_URL on purpose (standalone behind a proxy): a link prefetch
        // from localhost or a preview host is then a cross-origin fetch the browser refuses.
        if (/blocked by CORS policy/.test(text) && text.includes(new URL(SITE_URL).host) && own !== new URL(SITE_URL).origin) return;
        // The allow-list sees the address too: « Failed to load resource » carries it only as the source.
        if (allowedConsoleErrors.test(`${text} ${from}`)) return;
        problems.push(`console.error: ${text} (${from || 'no source'})`);
      });
      context.on('weberror', (webError) => {
        const text = webError.error().message;
        if (allowedConsoleErrors.test(text)) return;
        problems.push(`uncaught: ${text}`);
      });

      await provide();

      expect(problems, 'the page must not log errors or throw').toEqual([]);
    },
    { auto: true },
  ],

  memberPage: async ({ context, page, baseURL }, provide) => {
    await signIn(context, baseURL, MEMBER);
    await provide(page);
  },
  adminPage: async ({ context, page, baseURL }, provide) => {
    await signIn(context, baseURL, ADMIN);
    await provide(page);
  },
  treasurerPage: async ({ context, page, baseURL }, provide) => {
    await signIn(context, baseURL, TREASURER);
    await provide(page);
  },
});

async function signIn(
  context: import('@playwright/test').BrowserContext,
  baseURL: string | undefined,
  user: typeof MEMBER
): Promise<void> {
  if (!baseURL) throw new Error('baseURL is needed to sign a session cookie in.');
  // Same HMAC token the login route would set (SESSION_SECRET is shared with the server, see playwright.config.ts).
  const value = await signSessionToken(user);
  await context.addCookies([{ name: SESSION_COOKIE_NAME, value, url: baseURL }]);
}

export { expect };
