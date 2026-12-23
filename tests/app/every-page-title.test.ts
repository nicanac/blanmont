import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { adminLayoutTitle, layoutTitle, TITLE_TEMPLATE } from '@/app/lib/page-title';

const APP = path.resolve(import.meta.dirname, '../../app');

function pages(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return pages(full);
    return entry.name === 'page.tsx' ? [full] : [];
  });
}

const setsMetadata = (file: string): boolean =>
  fs.existsSync(file) && /export (const metadata|(async )?function generateMetadata)/.test(fs.readFileSync(file, 'utf8'));

describe('browser tab titles', () => {
  it.each(pages(APP).map((file) => path.relative(APP, file)))('%s has a title of its own', (page) => {
    // The home page keeps the name of the club.
    if (page === 'page.tsx') return;
    const file = path.join(APP, page);
    const source = fs.readFileSync(file, 'utf8');
    // A page that only redirects, or only answers « introuvable », never shows a tab title.
    if (/^\s*(permanentRedirect|redirect|notFound)\(/m.test(source) && !/return\s*[(<]/.test(source)) return;
    expect(setsMetadata(file) || setsMetadata(path.join(path.dirname(file), 'layout.tsx'))).toBe(true);
  });

  it('keeps the club name for the pages below a titled layout', () => {
    expect(layoutTitle('Mon compte')).toEqual({ title: { default: 'Mon compte', template: TITLE_TEMPLATE } });
    expect(adminLayoutTitle('Groupes')).toEqual({ title: { default: 'Groupes · Admin', template: TITLE_TEMPLATE } });
  });
});
