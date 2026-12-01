/**
 * @vitest-environment jsdom
 */
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import AdminHeaderActions from '@/app/admin/components/AdminHeaderActions';
import { Button, buttonVariants } from '@/app/components/ui/Button';

/** The `@utility action-row { … }` block of globals.css (jsdom applies no CSS, so read the source). */
function actionRowBlock(): string {
  const css = fs.readFileSync(path.join(process.cwd(), 'app', 'globals.css'), 'utf8');
  const start = css.indexOf('@utility action-row');
  expect(start, '@utility action-row missing in globals.css').toBeGreaterThanOrEqual(0);
  // Brace-match the block.
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error('unterminated @utility action-row');
}

describe('action-row: button rows that fill each line on phones', () => {
  it('only acts below `sm`, grows labelled controls and keeps icon buttons square', () => {
    const block = actionRowBlock();
    expect(block).toContain('@media (width < 40rem)');
    expect(block).toMatch(/& > :is\(a, button, \.action-row\):not\(\.flex-none\)\s*\{\s*flex: 1 1 auto;/);
    // Labels may wrap on a 320px screen instead of overflowing; the touch target stays 44px.
    expect(block).toMatch(/height: auto;/);
    expect(block).toMatch(/min-height: 2\.75rem;/);
  });

  it('is on the cartouche actions of every SheetHeader', () => {
    render(
      <SheetHeader
        sheet="Espace Membre"
        title="Mon pass membre"
        actions={<a href="/profile">Mon profil</a>}
      />
    );
    expect(screen.getByRole('link', { name: 'Mon profil' }).parentElement).toHaveClass(
      'action-row',
      'flex',
      'flex-wrap'
    );
  });

  it('is on the admin header actions (index cartouche and sub-page header)', () => {
    render(
      <AdminHeaderActions
        actions={[
          { label: 'Nouveau sondage', href: '/admin/sondages/new', variant: 'secondary' },
          { label: 'Nouvel article', href: '/admin/blog/new' },
        ]}
      />
    );
    expect(screen.getByRole('link', { name: 'Nouveau sondage' }).parentElement).toHaveClass(
      'action-row'
    );
  });

  it('keeps icon buttons out of the growth (flex-none), labelled buttons in', () => {
    expect(buttonVariants({ size: 'icon' })).toContain('flex-none');
    expect(buttonVariants({ size: 'default' })).not.toContain('flex-none');

    render(
      <Button size="icon" aria-label="Partager">
        <svg aria-hidden="true" />
      </Button>
    );
    expect(screen.getByRole('button', { name: 'Partager' })).toHaveClass('flex-none');
  });
});
