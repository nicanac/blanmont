/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

import FeedbackList from '@/app/traces/[id]/FeedbackList';

const base = { traceId: 't1', rating: 4, memberId: 'm1', memberName: 'Julie', createdAt: '2026-12-05T10:00:00.000Z' };

describe('FeedbackList quick answers', () => {
  it('shows the answers of a review as chips', () => {
    render(
      <FeedbackList
        authors={{}}
        feedbackList={[{ ...base, id: 'f1', comment: 'Top', answers: { surface: 'lisse', traffic: 'calme' } }]}
      />
    );
    const chips = screen.getByRole('list', { name: 'Réponses rapides' });
    expect(chips.textContent).toContain('Revêtement : Lisse');
    expect(chips.textContent).toContain('Circulation : Calme');
  });

  it('shows no chips for a review without answers', () => {
    render(<FeedbackList authors={{}} feedbackList={[{ ...base, id: 'f1', comment: 'Top' }]} />);
    expect(screen.queryByRole('list', { name: 'Réponses rapides' })).toBeNull();
  });
});
