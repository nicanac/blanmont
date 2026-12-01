/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin',
}));
vi.mock('@/app/actions', () => ({ deleteWeekendPollResponseAction: vi.fn() }));
vi.mock('@/app/admin/blog/actions', () => ({ deleteBlogPostAction: vi.fn() }));

import BlogPostsTable, { type BlogPostRow } from '@/app/admin/blog/components/BlogPostsTable';
import PollResponsesTable, { type PollResponseRow } from '@/app/admin/sondages/[id]/components/PollResponsesTable';

/** First-cell text of every body row, top to bottom. */
function firstCells(): string[] {
  const [, ...rows] = screen.getAllByRole('row');
  return rows.map((row) => within(row).getAllByRole('cell')[0].textContent?.trim() ?? '');
}

const header = (name: string): HTMLElement => screen.getByRole('columnheader', { name });

beforeEach(() => {
  window.history.replaceState(null, '', '/admin');
});

describe('BlogPostsTable sort', () => {
  const post = (id: string, title: string, author: string, day: number, isPublished = true): BlogPostRow => ({
    id, slug: id, title, excerpt: '', author, category: 'Actualité', isPublished,
    publishedTs: Date.UTC(2026, 10, day), dateLabel: `${day} nov. 2026`,
  });
  const posts = [post('a', 'Brevet', 'Zoé', 30), post('b', 'Ardennes', 'Marc', 12, false), post('c', 'Classique', 'Anne', 20)];

  it('opens newest first, marked on the Date header', () => {
    render(<BlogPostsTable posts={posts} />);
    expect(header('Date').getAttribute('aria-sort')).toBe('descending');
    expect(firstCells()).toEqual(['Brevet', 'Classique', 'Ardennes']);
  });

  it('sorts by author, then by status (published first)', () => {
    render(<BlogPostsTable posts={posts} />);
    fireEvent.click(within(header('Auteur')).getByRole('button'));
    expect(firstCells()).toEqual(['Classique', 'Ardennes', 'Brevet']);
    fireEvent.click(within(header('Statut')).getByRole('button'));
    expect(firstCells()).toEqual(['Brevet', 'Classique', 'Ardennes']);
    expect(window.location.search).toBe('?tri=statut&ordre=asc');
  });
});

describe('PollResponsesTable sort', () => {
  const response = (id: string, memberName: string, slots: string[], updatedAt: string): PollResponseRow =>
    ({ id, pollId: 'p', memberId: id, memberName, slots, updatedAt, dateLabel: updatedAt } as unknown as PollResponseRow);
  const responses = [
    response('1', 'Zoé', [], '2026-11-28T10:00:00Z'),
    response('2', 'Marc', ['samedi-matin'], '2026-11-27T10:00:00Z'),
    response('3', 'Anne', ['dimanche-matin'], '2026-11-29T10:00:00Z'),
  ];

  it('keeps the incoming order until a header is clicked', () => {
    render(<PollResponsesTable pollId="p" responses={responses} />);
    expect(firstCells()).toEqual(['Zoé', 'Marc', 'Anne']);
    expect(screen.getAllByRole('columnheader').some((th) => th.hasAttribute('aria-sort'))).toBe(false);
  });

  it('puts absents after riders on Disponibilité and sorts dates as dates', () => {
    render(<PollResponsesTable pollId="p" responses={responses} />);
    const disponibilite = within(header('Disponibilité')).getByRole('button');
    fireEvent.click(disponibilite);
    expect(firstCells()[2]).toBe('Zoé');
    // Descending reverses the whole order: the absents come first (who has not signed up).
    fireEvent.click(disponibilite);
    expect(firstCells()[0]).toBe('Zoé');
    fireEvent.click(within(header('Date')).getByRole('button'));
    expect(firstCells()).toEqual(['Marc', 'Zoé', 'Anne']);
  });
});
