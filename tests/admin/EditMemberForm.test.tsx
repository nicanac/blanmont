/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EditMemberPage from '@/app/admin/members/[id]/edit/page';
import { pick, selectValue } from '@/tests/utils/select';

const push = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
  usePathname: () => '/admin/members/mem-1/edit',
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

/** A promise `use()` can read synchronously, as in the framework. */
function resolvedParams(id: string): Promise<{ id: string }> {
  const value = { id };
  return Object.assign(Promise.resolve(value), { status: 'fulfilled' as const, value });
}

describe('EditMemberPage preferredGroup handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps an unset preferredGroup empty (Non défini) instead of silently saving B', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init?.method || init.method === 'GET') {
        return Response.json({
          id: 'mem-1',
          name: 'Christian Marquigny',
          firstName: 'Christian',
          lastName: 'Marquigny',
          role: ['Member'],
          cotisation2026Status: 'paid',
        });
      }
      return Response.json({ success: true });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<EditMemberPage params={resolvedParams('mem-1')} />);

    const select = await screen.findByLabelText(/Groupe habituel d'allure/i);
    expect(selectValue(select)).toBe('');
    expect(select.closest('form')!.querySelector('input[name="preferredGroup"]')).toHaveValue('');

    fireEvent.submit(select.closest('form')!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const putBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(putBody.preferredGroup).toBeNull();
    vi.unstubAllGlobals();
  });

  it('preserves an existing preferredGroup and submits null when cleared back to Non défini', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init?.method || init.method === 'GET') {
        return Response.json({
          id: 'mem-2',
          name: 'Adrien Delforge',
          firstName: 'Adrien',
          lastName: 'Delforge',
          role: ['Member'],
          preferredGroup: 'A',
        });
      }
      return Response.json({ success: true });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<EditMemberPage params={resolvedParams('mem-2')} />);

    const select = await screen.findByLabelText(/Groupe habituel d'allure/i);
    expect(selectValue(select)).toBe('A');

    pick(select, '');
    expect(selectValue(select)).toBe('');
    fireEvent.submit(select.closest('form')!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const putBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(putBody.preferredGroup).toBeNull();
    vi.unstubAllGlobals();
  });
});
