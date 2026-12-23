/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useParams: () => ({ id: 'inconnu' }),
}));

import EditBlogPostPage from '@/app/admin/blog/[id]/edit/page';
import ResetPasswordPage from '@/app/admin/members/[id]/reset-password/page';
import ViewEquipmentPage from '@/app/admin/equipements/[id]/page';

/** A promise `use()` can read synchronously, as in the framework. */
const params = Object.assign(Promise.resolve({ id: 'inconnu' }), {
  status: 'fulfilled' as const,
  value: { id: 'inconnu' },
});

const PAGES: [string, () => React.ReactElement, string][] = [
  ['article', () => <EditBlogPostPage params={params} />, 'Cet article n’existe plus'],
  ['mot de passe', () => <ResetPasswordPage params={params} />, 'Ce membre n’existe plus'],
  ['équipement', () => <ViewEquipmentPage />, 'Cet équipement n’existe plus'],
];

describe('admin pages opened on a record that is not there', () => {
  const fetchMock = vi.fn();
  beforeEach(() => vi.stubGlobal('fetch', fetchMock));
  afterEach(() => vi.unstubAllGlobals());

  it.each(PAGES)('%s: says so instead of showing an empty form', async (_name, page, title) => {
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
    render(page());
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it.each(PAGES)('%s: offers to retry when the read failed', async (_name, page) => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    render(page());
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});
