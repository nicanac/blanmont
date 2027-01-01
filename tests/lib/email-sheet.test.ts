import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EMAIL_HEADER_PATH,
  EMAIL_INKS,
  emailButton,
  emailFacts,
  emailFallbackLink,
  emailHeading,
  emailNote,
  emailParagraph,
  emailRoster,
  renderEmail,
} from '@/app/lib/mail/email-sheet';
import { SITE_URL } from '@/app/constants/site';

const EVIL = '"><script>x</script>';
const html = renderEmail({
  preheader: EVIL,
  title: EVIL,
  blocks: [
    emailParagraph(EVIL),
    emailHeading(EVIL),
    emailButton(EVIL, `https://a.example/${EVIL}`),
    emailFacts([[EVIL, EVIL]]),
    emailRoster([{ name: EVIL, detail: EVIL }, { name: 'Zoé' }]),
    emailNote(EVIL, EVIL),
    emailFallbackLink(EVIL, `https://a.example/${EVIL}`),
  ],
});

describe('e-mail layout', () => {
  it('uses the inks of the design system', () => {
    const css = readFileSync('app/globals.css', 'utf8');
    for (const [name, hex] of Object.entries(EMAIL_INKS)) expect(css).toContain(`--color-${name}: ${hex};`);
  });

  it('escapes every text it is given', () => {
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('opens with the map band from the public site, named for programs that block pictures', () => {
    expect(existsSync(`public${EMAIL_HEADER_PATH}`)).toBe(true);
    expect(html).toContain(`src="${SITE_URL}${EMAIL_HEADER_PATH}"`);
    expect(html).toContain('alt="Cyclo Club Saint-Martin Blanmont"');
  });

  it('calls no other server, runs no script and stays far under the size where Gmail cuts a message', () => {
    const loaded = [...html.matchAll(/(?:src="|url\(|@import\s*")([^")]+)/g)].map((m) => m[1]);
    expect(loaded.every((url) => url.startsWith(SITE_URL))).toBe(true);
    expect(html).not.toMatch(/<(script|link|iframe|form)\b/);
    expect(html.length).toBeLessThan(60_000);
  });
});
