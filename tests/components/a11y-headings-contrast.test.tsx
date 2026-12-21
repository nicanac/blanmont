/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { LockClosedIcon } from '@heroicons/react/24/outline';
import EmptyState from '@/app/components/ui/EmptyState';
import BlogCard from '@/app/features/blog/components/BlogCard';
import type { BlogPost } from '@/app/types';

const read = (path: string): string => readFileSync(path, 'utf8');

describe('heading levels (#350)', () => {
  it('prints the blog card title as an h2 under the page h1', () => {
    const post = { id: 'p1', slug: 'a', title: 'Une sortie', excerpt: 'Résumé', author: 'Julie', date: '2026-11-28', category: 'Récit' } as unknown as BlogPost;
    render(<BlogCard post={post} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Une sortie' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
  });

  it('lets an empty state sit right under the h1 with an h2', () => {
    const { rerender } = render(<EmptyState icon={LockClosedIcon} title="Connexion requise" description="x" />);
    expect(screen.getByRole('heading', { level: 3, name: 'Connexion requise' })).toBeInTheDocument();
    rerender(<EmptyState icon={LockClosedIcon} title="Connexion requise" description="x" headingLevel={2} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Connexion requise' })).toBeInTheDocument();
  });

  it('keeps « Partager cette chronique » at h2 and the Saturday ride empty state at h2', () => {
    expect(read('app/blog/[slug]/page.tsx')).toMatch(/<h2[^>]*>\s*Partager cette chronique\s*<\/h2>/);
    const ride = read('app/features/saturday-ride/components/SaturdayRideView.tsx');
    expect(ride).toContain('headingLevel={2}');
    // The empty state is the shared EmptyState, raised to h2 under the page h1.
    expect(ride).toMatch(/title="Aucune session de vote active"\s+headingLevel=\{2\}/);
  });
});

describe('small-text ink pairs (#275)', () => {
  it('has no translucent white on a vert or brand ground', () => {
    for (const file of ['app/components/home/CarreVertBand.tsx', 'app/components/carte/SheetHeader.tsx']) {
      expect(read(file), file).not.toMatch(/text-white\/(80|85|90)/);
    }
    expect(read('app/components/layout/Navbar.tsx') + read('app/components/layout/navbar/MobileNavDrawer.tsx')).not.toContain('text-white/85');
  });

  it('prints the weekday in the strong ink on recessed cells and the next-ride tile', () => {
    // The view is split: the agenda card carries the date stamp, the month grid the weekday header.
    const agenda = read('app/calendrier/AgendaItem.tsx');
    const grid = read('app/calendrier/MonthGrid.tsx');
    // The today pair used to be swapped (pale red by day): it now reads strong by day, soft by night.
    expect(agenda + grid).not.toContain("'text-brand-soft dark:text-brand'");
    expect(agenda).toContain("? 'text-brand-strong dark:text-brand-soft'");
    expect(grid).toContain("wd.isWeekend ? 'text-brand-strong dark:text-brand-soft bg-paper-2 dark:bg-night-3'");
  });

  it('puts ink, not white, on the amber admin actions and green chips on the strong ink', () => {
    expect(read('app/admin/components/AdminHelpModal.tsx')).toContain('text-ink text-xs bg-ambre');
    expect(read('app/components/home/WeekendBoard.tsx')).toContain('bg-vert-tint text-vert-strong');
    expect(read('app/components/layout/navbar/MobileNavDrawer.tsx')).toContain('bg-vert-tint px-2 py-0.5 text-legend font-bold uppercase tracking-wider text-vert-strong');
  });
});
