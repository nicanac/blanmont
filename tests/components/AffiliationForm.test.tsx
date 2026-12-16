/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AffiliationForm from '@/app/affiliation/AffiliationForm';
import AffiliationsInbox from '@/app/admin/affiliations/components/AffiliationsInbox';
import { defaultAffiliationConfig } from '@/app/lib/affiliation/config';
import type { AffiliationRequest } from '@/app/types/affiliation';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/admin/affiliations' }));

const estimate = (): string =>
  screen.getByRole('table', { name: /Estimation/ }).querySelector('tfoot td')!.textContent!;

function fillApplicantStep({ birthDate = '1990-05-15' }: { birthDate?: string } = {}) {
  fireEvent.change(screen.getByLabelText(/^Nom/), { target: { value: 'Dupont' } });
  fireEvent.change(screen.getByLabelText(/^Prénom/), { target: { value: 'Jean' } });
  fireEvent.change(screen.getByLabelText(/^E-mail/), { target: { value: 'jean.dupont@example.be' } });
  fireEvent.change(screen.getByLabelText(/^Date de naissance/), { target: { value: birthDate } });
  fireEvent.change(screen.getByLabelText(/^Rue et numéro/), { target: { value: 'Rue de la Gare 12' } });
  fireEvent.change(screen.getByLabelText(/^Code postal/), { target: { value: '1450' } });
  fireEvent.change(screen.getByLabelText(/^Commune/), { target: { value: 'Chastre' } });
  fireEvent.change(screen.getByLabelText(/^GSM/), { target: { value: '+32 470 12 34 56' } });
  fireEvent.change(screen.getByLabelText(/^Téléphone en cas d’urgence/), {
    target: { value: '+32 475 98 76 54' },
  });
}

describe('AffiliationForm', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the stepper header with active step and omits disabled sections', () => {
    const { unmount } = render(<AffiliationForm config={defaultAffiliationConfig(2027)} />);
    expect(
      screen.getByRole('heading', { level: 2, name: /Votre bulletin d’affiliation 2027/ })
    ).toHaveAttribute('id', 'bulletin-title');

    const nav = screen.getByRole('navigation', { name: /Progression du formulaire/ });
    const items = within(nav).getAllByRole('listitem');
    expect(items.map((el) => el.textContent?.trim())).toEqual([
      '1Affilié',
      '2Pratique',
      '3Famille',
      '4Options',
      '5Vérification',
    ]);
    expect(items[0]).toHaveAttribute('aria-current', 'step');
    expect(items[1]).not.toHaveAttribute('aria-current');
    expect(screen.queryByRole('button', { name: /Retour/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continuer/ })).toBeInTheDocument();
    unmount();

    const reduced = defaultAffiliationConfig(2027);
    reduced.fields.disciplines = { ...reduced.fields.disciplines, enabled: false };
    reduced.fields.membershipType = { ...reduced.fields.membershipType, enabled: false };
    reduced.fields.ffbcNumber = { ...reduced.fields.ffbcNumber, enabled: false };
    reduced.maxPeople = 1;
    render(<AffiliationForm config={reduced} />);

    const reducedItems = within(
      screen.getByRole('navigation', { name: /Progression du formulaire/ })
    ).getAllByRole('listitem');
    expect(reducedItems.map((el) => el.textContent?.trim())).toEqual([
      '1Affilié',
      '2Options',
      '3Vérification',
    ]);
  });

  it('validates the current step on Continuer, marks aria-invalid, focuses the first invalid field, and clears on input', () => {
    const config = defaultAffiliationConfig(2027);
    config.fields.profession = { ...config.fields.profession, enabled: false };
    render(<AffiliationForm config={config} />);

    expect(screen.queryByLabelText(/Profession/)).not.toBeInTheDocument();
    const lastName = screen.getByLabelText(/^Nom/);
    expect(lastName).toHaveAttribute('aria-invalid', 'false');
    expect(lastName).not.toHaveAttribute('aria-describedby');

    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    expect(screen.getByRole('heading', { level: 3, name: 'Affilié principal' })).toBeInTheDocument();
    expect(lastName).toHaveAttribute('aria-invalid', 'true');
    expect(lastName).toHaveAttribute('aria-describedby', 'aff-applicant-lastName-error');
    expect(document.activeElement).toBe(lastName);
    expect(screen.getByText('Nom requis')).toBeInTheDocument();

    fireEvent.change(lastName, { target: { value: 'Dupont' } });
    expect(lastName).toHaveAttribute('aria-invalid', 'false');
    expect(lastName).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText('Nom requis')).not.toBeInTheDocument();
  });

  it('walks through all steps, updates the live Décompte, enforces minor consent, and shows admin questions', () => {
    const config = {
      ...defaultAffiliationConfig(2027),
      questions: [
        {
          id: 'q-1',
          label: 'Comment avez-vous connu le club ?',
          type: 'text' as const,
          required: true,
        },
      ],
    };
    render(<AffiliationForm config={config} />);

    // Step 1: minor birthDate triggers 25,00 € youth estimate
    expect(estimate()).toMatch(/50,00/);
    const madame = screen.getByRole('radio', { name: 'Madame' });
    expect(madame).toHaveClass('sr-only');
    fireEvent.click(madame);
    expect(madame).toBeChecked();
    expect(madame.closest('label')).toHaveClass('bg-ink');
    expect(screen.getByLabelText(/^Nom/)).toHaveAttribute('placeholder', 'ex. : Dupont');

    fillApplicantStep({ birthDate: '2012-04-01' });
    expect(estimate()).toMatch(/25,00/);
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 2: Pratique (pills + cards)
    expect(screen.getByRole('heading', { level: 3, name: 'Pratique et affiliation' })).toBeInTheDocument();
    const route = screen.getByRole('checkbox', { name: 'Route' });
    fireEvent.click(route);
    expect(route).toBeChecked();
    expect(route.closest('label')).toHaveClass('bg-ink');
    const member = screen.getByRole('radio', { name: /^Membre\s*Assurance FFBC/ });
    expect(member).toBeChecked();
    expect(member.closest('label')).toHaveClass('ring-1');
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 3: Famille
    expect(screen.getByRole('heading', { level: 3, name: 'Membres de la famille' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ajouter un membre de la famille/ }));
    expect(screen.getByText('Membre 2')).toBeInTheDocument();
    expect(estimate()).toMatch(/60,00/);

    fireEvent.change(document.getElementById('aff-family-0-firstName')!, { target: { value: 'Tom' } });
    fireEvent.change(document.getElementById('aff-family-0-birthDate')!, { target: { value: '1992-07-10' } });
    fireEvent.click(within(document.getElementById('aff-family-0-disciplines')!).getByRole('checkbox', { name: 'VTT' }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 4: Options (jerseys, extra admin question, minor parental consent, general consent)
    expect(screen.getByRole('heading', { level: 3, name: 'Options et accord' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Comment avez-vous connu le club/)).toBeRequired();
    expect(screen.getByLabelText(/parent ou tuteur légal/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Maillot courte manche/), { target: { value: '2' } });
    expect(estimate()).toMatch(/176,00/);

    // Cannot pass Options without consents and required extra question
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    expect(screen.getByRole('heading', { level: 3, name: 'Options et accord' })).toBeInTheDocument();
    expect(document.getElementById('aff-consent-error')).toHaveTextContent(/Vous devez accepter les conditions/);

    fireEvent.click(screen.getByLabelText(/Je certifie/));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));
    expect(screen.getByRole('heading', { level: 3, name: 'Options et accord' })).toBeInTheDocument();
    expect(document.getElementById('aff-q-q-1-error')).toHaveTextContent(/réponse requise/);

    fireEvent.change(screen.getByLabelText(/Comment avez-vous connu le club/), { target: { value: 'Bouche à oreille' } });
    fireEvent.click(screen.getByLabelText(/parent ou tuteur légal/));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 5: Vérification
    expect(screen.getByRole('heading', { level: 3, name: 'Vérifiez vos réponses' })).toBeInTheDocument();
    expect(screen.getByText('Jean Dupont')).toBeInTheDocument();
    expect(screen.getByText('Bouche à oreille')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Envoyer mon bulletin 2027/ })).toBeInTheDocument();
  });

  it('supports Modifier from Review and returns straight back via Retour à la vérification', () => {
    render(<AffiliationForm config={defaultAffiliationConfig(2027)} />);

    // Step 1
    fillApplicantStep();
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 2
    fireEvent.click(screen.getByRole('checkbox', { name: 'Route' }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 3 (skip adding family)
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 4
    fireEvent.click(screen.getByLabelText(/Je certifie/));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    // Step 5: Review
    expect(screen.getByRole('heading', { level: 3, name: 'Vérifiez vos réponses' })).toBeInTheDocument();
    expect(screen.getByText('Jean Dupont')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Modifier : Affilié principal' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Affilié principal' })).toBeInTheDocument();
    const returnBtn = screen.getByRole('button', { name: 'Retour à la vérification' });
    expect(returnBtn).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Prénom/), { target: { value: 'Marc' } });
    fireEvent.click(returnBtn);

    expect(screen.getByRole('heading', { level: 3, name: 'Vérifiez vos réponses' })).toBeInTheDocument();
    expect(screen.getByText('Marc Dupont')).toBeInTheDocument();
  });

  it('submits the payload on Review, shows confirmation, and resets on Envoyer un autre bulletin', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        quote: { tariff: 'single', lines: [{ label: 'Membre unique', amount: 5000 }], total: 5000 },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AffiliationForm config={defaultAffiliationConfig(2027)} />);

    fillApplicantStep();
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Route' }));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    fireEvent.click(screen.getByLabelText(/Je certifie/));
    fireEvent.click(screen.getByRole('button', { name: /Continuer/ }));

    fireEvent.click(screen.getByRole('button', { name: /Envoyer mon bulletin 2027/ }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 3, name: 'Bulletin bien reçu' })).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/affiliation');
    expect(init.method).toBe('POST');
    const sentBody = JSON.parse(init.body as string);
    expect(sentBody.applicant.firstName).toBe('Jean');
    expect(sentBody.applicant.disciplines).toEqual(['route']);
    expect(sentBody.consent).toBe(true);

    expect(screen.getByText('BE70 0682 2496 2225')).toBeInTheDocument();
    expect(screen.getByText('Affiliation 2027 Jean Dupont')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Envoyer un autre bulletin' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Affilié principal' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Prénom/)).toHaveValue('');
  });
});

describe('AffiliationsInbox', () => {
  const request: AffiliationRequest = {
    id: 'aff_1',
    season: 2027,
    status: 'new',
    applicant: { firstName: 'Jean', lastName: 'Dupont', email: 'jean@example.be', city: 'Chastre' },
    family: [{ firstName: 'Tom', lastName: 'Dupont' }],
    jerseys: 0,
    quote: { tariff: 'family', lines: [], total: 6000 },
    createdAt: '2026-12-14T10:00:00.000Z',
  };

  it('lists the season’s bulletins with their estimate and links to the detail', () => {
    render(<AffiliationsInbox initialRequests={[request, { ...request, id: 'aff_old', season: 2026 }]} season={2027} open />);
    const link = screen.getByRole('link', { name: 'Jean Dupont' });
    expect(link).toHaveAttribute('href', '/admin/affiliations/aff_1');
    expect(screen.getByText(/60,00/)).toBeInTheDocument();
    expect(screen.getByText('estimé')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Jean Dupont' })).toHaveLength(1);
  });

  it('shows an empty state that points to the public page', () => {
    render(<AffiliationsInbox initialRequests={[]} season={2027} open={false} />);
    expect(screen.getByText(/Aucun bulletin 2027/)).toBeInTheDocument();
    expect(screen.getByText('Bulletin fermé')).toBeInTheDocument();
  });
});
