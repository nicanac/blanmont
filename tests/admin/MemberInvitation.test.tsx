/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import AffiliationRequestDetail from '@/app/admin/affiliations/components/AffiliationRequestDetail';
import NewMemberPage from '@/app/admin/members/new/page';
import EditMemberPage from '@/app/admin/members/[id]/edit/page';
import { convertAffiliationAction } from '@/app/admin/affiliations/actions';
import { defaultAffiliationConfig } from '@/app/lib/affiliation/config';
import type { AffiliationRequest } from '@/app/types/affiliation';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/members',
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/admin/affiliations/actions', () => ({
  convertAffiliationAction: vi.fn(),
  deleteAffiliationAction: vi.fn(),
  setAffiliationStatusAction: vi.fn(),
  updateAffiliationDetailsAction: vi.fn(),
}));

const INVITE = 'Inviter à se connecter';

const bulletin = {
  id: 'aff_1',
  season: 2027,
  status: 'new',
  createdAt: '2027-01-01T10:00:00.000Z',
  applicant: { firstName: 'Zoé', lastName: 'Essai', email: 'zoe@exemple.be' },
  family: [
    { firstName: 'Lou', lastName: 'Essai', email: 'zoe@exemple.be' },
    { firstName: 'Max', lastName: 'Essai', email: 'max@exemple.be' },
  ],
  jerseys: 0,
  quote: { lines: [], total: 6000, tariff: 'family' },
} as unknown as AffiliationRequest;

beforeEach(() => vi.clearAllMocks());

describe('« Inviter à se connecter »', () => {
  it('appears on the bulletin once the members exist, only for an address of their own', async () => {
    vi.mocked(convertAffiliationAction).mockResolvedValue({
      success: true,
      people: ['p0', 'p1', 'p2'].map((key) => ({ key, name: key, memberId: `m-${key}` })),
    });
    render(<AffiliationRequestDetail initialRequest={bulletin} config={defaultAffiliationConfig(2027)} />);
    expect(screen.queryByRole('link', { name: INVITE })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Créer 3 membres' }));
    const links = await screen.findAllByRole('link', { name: INVITE });
    expect(links.map((l) => new URL(l.getAttribute('href')!).pathname)).toEqual(['zoe@exemple.be', 'max@exemple.be']);
    expect(screen.getByText('Sans e-mail à son nom : pas de connexion au site.')).toBeInTheDocument();
  });

  it('is offered right after a manual creation, and a refused address says why', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ success: true, id: 'x' }));
    vi.stubGlobal('fetch', fetchMock);
    render(<NewMemberPage />);
    fireEvent.change(screen.getByLabelText('Nom *'), { target: { value: 'Essai' } });
    fireEvent.change(screen.getByLabelText('Prénom *'), { target: { value: 'Yves' } });
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'yves@exemple.be' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer le membre' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const options = vi.mocked(toast.success).mock.calls[0][1] as { action: React.ReactNode };
    const view = render(<>{options.action}</>);
    expect(within(view.container).getByRole('link', { name: INVITE }).getAttribute('href')).toMatch(/^mailto:yves@exemple\.be\?/);

    fetchMock.mockResolvedValue(Response.json({ error: 'Adresse déjà prise' }, { status: 400 }));
    fireEvent.click(screen.getByRole('button', { name: 'Créer le membre' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Adresse déjà prise'));
  });

  it('is on the record for the saved address, and absent without one', async () => {
    const params = (id: string) =>
      Object.assign(Promise.resolve({ id }), { status: 'fulfilled' as const, value: { id } });
    const member = { name: 'Yves Essai', firstName: 'Yves', lastName: 'Essai', role: ['Member'] };
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ...member, email: 'yves@exemple.be' })));
    const first = render(<EditMemberPage params={params('m1')} />);
    fireEvent.change(await screen.findByLabelText(/^Email/), { target: { value: 'autre@exemple.be' } });
    expect(screen.getByRole('link', { name: INVITE }).getAttribute('href')).toMatch(/^mailto:yves@exemple\.be\?/);
    first.unmount();

    vi.stubGlobal('fetch', vi.fn(async () => Response.json(member)));
    render(<EditMemberPage params={params('m2')} />);
    await screen.findByLabelText(/^Email/);
    expect(screen.queryByRole('link', { name: INVITE })).toBeNull();
  });
});
