/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import MemberPassClient from '@/app/profile/pass/MemberPassClient';
import { getMemberProfileAction, updateMemberEmergencyAction } from '@/app/actions';
import * as authContext from '@/app/context/AuthContext';
import { pick, selectValue } from '@/tests/utils/select';

// The fixtures are paid for 2026: read them in 2026, whatever the day the suite runs.
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T10:00:00Z') }));
afterAll(() => void vi.useRealTimers());

const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockRouter = {
  push: mockPush,
  replace: mockReplace,
};

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => mockRouter,
}));

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('next/image', () => ({
  default: ({ src, alt, ...props }: any) => (
    <img src={src} alt={alt} {...props} />
  ),
}));

vi.mock('@/app/actions', () => ({
  getMemberProfileAction: vi.fn(),
  updateMemberEmergencyAction: vi.fn(),
}));

vi.mock('@/app/lib/qrcode', () => ({
  generateQrCodeSvg: vi.fn().mockResolvedValue('<svg data-testid="qr-svg"></svg>'),
  generateQrCodeDataUrl: vi.fn().mockResolvedValue('data:image/png;base64,mock'),
}));

vi.mock('sonner', () => ({
  toast: {
    loading: vi.fn().mockReturnValue('toast-1'),
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe('MemberPassClient (/profile/pass)', () => {
  const mockUser = {
    id: 'member-101',
    name: 'Nicolas Bruyère',
    username: 'bruyere.nicolas@gmail.com',
    email: 'bruyere.nicolas@gmail.com',
    role: ['Capitaine de route', 'Membre'],
    avatarUrl: 'https://images.unsplash.com/photo-cyclist.jpg',
  };

  const mockProfile = {
    id: 'member-101',
    name: 'Nicolas Bruyère',
    email: 'bruyere.nicolas@gmail.com',
    phone: '+32 470 11 22 33',
    photoUrl: 'https://images.unsplash.com/photo-cyclist.jpg',
    preferredGroup: 'A' as const,
    cotisation2026Status: 'paid' as const,
    cotisation2026PaidAt: '15/01/2026',
    ffbcLicenseNumber: '2026-B-998877',
    iceContactName: 'Marie Dupont',
    iceContactPhone: '+32 470 99 88 77',
    iceRelationship: 'Conjointe',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    vi.spyOn(authContext, 'useAuth').mockReturnValue({
      loginWithReason: vi.fn(),
      user: mockUser,
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      logout: vi.fn(),
      updateUser: vi.fn(),
      isAdmin: false,
    });

    vi.mocked(getMemberProfileAction).mockResolvedValue(mockProfile);
    vi.mocked(updateMemberEmergencyAction).mockResolvedValue({ success: true });
  });

  it('renders official member card with name, FFBC license, and 2026 cotisation status', async () => {
    render(<MemberPassClient />);

    expect(await screen.findByText('Nicolas Bruyère')).toBeInTheDocument();
    expect(screen.getByText('CC Saint-Martin Blanmont')).toBeInTheDocument();
    expect(screen.getByText('2026-B-998877')).toBeInTheDocument();
    expect(screen.getByText('En règle pour la saison')).toBeInTheDocument();
    // The group is printed in the cartouche legend and on the photo.
    expect(screen.getAllByText(/Groupe A/i).length).toBeGreaterThan(0);
  });

  it('provides a 1-tap direct call button for the emergency contact (ICE)', async () => {
    render(<MemberPassClient />);

    expect(await screen.findByText('Marie Dupont')).toBeInTheDocument();
    expect(screen.getByText('Lien : Conjointe')).toBeInTheDocument();

    const callButton = screen.getByRole('link', {
      name: /Appel direct ICE : \+32 470 99 88 77/i,
    });
    expect(callButton).toBeInTheDocument();
    expect(callButton).toHaveAttribute('href', 'tel:+32 470 99 88 77');

    // 112 emergency services link
    const emergency112 = screen.getByRole('link', {
      name: /Appeler le 112/i,
    });
    expect(emergency112).toHaveAttribute('href', 'tel:112');
  });

  it('allows toggling between Pointage au départ and Fiche de secours ICE QR codes', async () => {
    render(<MemberPassClient />);

    await screen.findByText('Pointage express au départ');

    const iceTab = screen.getByRole('button', { name: /Fiche de secours ICE/i });
    act(() => {
      fireEvent.click(iceTab);
    });

    expect(
      screen.getByText('Carte de secours vCard numérique')
    ).toBeInTheDocument();

    const pointageTab = screen.getByRole('button', { name: /Pointage au départ/i });
    act(() => {
      fireEvent.click(pointageTab);
    });

    expect(
      screen.getByText('Pointage de la sortie du club')
    ).toBeInTheDocument();
  });

  it('opens and closes the fullscreen QR code modal for departure check-in', async () => {
    render(<MemberPassClient />);

    await screen.findByText('Pointage express au départ');

    const fullscreenBtn = screen.getByRole('button', { name: /Plein écran/i });
    fireEvent.click(fullscreenBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText('Montez la luminosité au maximum pour le scan en extérieur.')
    ).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: 'Fermer le plein écran' });
    fireEvent.click(closeBtn);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the screen on only while the full-screen QR is open', async () => {
    const sentinel = { released: false, release: vi.fn(async () => { sentinel.released = true; }) };
    const request = vi.fn(async () => sentinel);
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    try {
      render(<MemberPassClient />);
      await screen.findByText('Pointage express au départ');
      expect(request).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /Plein écran/i }));
      expect(await screen.findByText('L’écran reste allumé tant que le QR code est affiché.')).toBeInTheDocument();
      expect(request).toHaveBeenCalledWith('screen');

      fireEvent.click(screen.getByRole('button', { name: 'Fermer le plein écran' }));
      expect(sentinel.release).toHaveBeenCalled();
    } finally {
      // @ts-expect-error test cleanup of the stubbed API
      delete navigator.wakeLock;
    }
  });

  it('allows editing emergency contact and FFBC license directly from the pass', async () => {
    render(<MemberPassClient />);

    await screen.findByText('Nicolas Bruyère');

    const editButtons = screen.getAllByRole('button', { name: /Modifier/i });
    fireEvent.click(editButtons[0]);

    expect(
      screen.getByText('Mettre à jour ma carte et mes coordonnées')
    ).toBeInTheDocument();

    const licenseInput = screen.getByPlaceholderText('ex. : 2026-B-12345');
    fireEvent.change(licenseInput, { target: { value: '2026-B-554433' } });

    const saveBtn = screen.getByRole('button', { name: /Enregistrer/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(updateMemberEmergencyAction).toHaveBeenCalledWith(
        expect.objectContaining({
          ffbcLicenseNumber: '2026-B-554433',
        })
      );
    });
  });

  it('shows the blood group on the pass and saves it from the edit form (#467)', async () => {
    vi.mocked(getMemberProfileAction).mockResolvedValue({ ...mockProfile, bloodGroup: 'O+' });
    render(<MemberPassClient />);

    expect(await screen.findByText('O+')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Modifier/i })[0]);
    const select = screen.getByLabelText(/Groupe sanguin/i);
    expect(selectValue(select)).toBe('O+');
    pick(select, 'AB-');
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/i }));

    await waitFor(() => {
      expect(updateMemberEmergencyAction).toHaveBeenCalledWith(expect.objectContaining({ bloodGroup: 'AB-' }));
    });
  });

  it('keeps the blood group and the ICE contact out of localStorage, on load and after an edit', async () => {
    vi.mocked(getMemberProfileAction).mockResolvedValue({
      ...mockProfile,
      bloodGroup: 'O+',
      iceContactName: 'Anne Durand',
      iceContactPhone: '0471 11 22 33',
    });
    render(<MemberPassClient />);
    expect(await screen.findByText('O+')).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem('cc_blanmont_member_pass_cache')).not.toBeNull());
    expect(localStorage.getItem('cc_blanmont_member_pass_cache')).not.toMatch(/O\+|Anne Durand|0471 11 22 33/);

    fireEvent.click(screen.getAllByRole('button', { name: /Modifier/i })[0]);
    pick(screen.getByLabelText(/Groupe sanguin/i), 'AB-');
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/i }));
    await waitFor(() => expect(updateMemberEmergencyAction).toHaveBeenCalled());

    // The edit rewrites the cache: it must still carry none of the health data.
    expect(localStorage.getItem('cc_blanmont_member_pass_cache')).not.toMatch(/AB-|bloodGroup|iceContact/);
  });

  it('strips a legacy cache entry that still holds health data when the pass opens offline', async () => {
    localStorage.setItem(
      'cc_blanmont_member_pass_cache',
      JSON.stringify({ ...mockProfile, bloodGroup: 'B+', iceContactName: 'Legacy Contact' })
    );
    vi.mocked(getMemberProfileAction).mockRejectedValue(new Error('Network error'));
    render(<MemberPassClient />);
    expect(await screen.findByText('Hors-Ligne')).toBeInTheDocument();
    expect(localStorage.getItem('cc_blanmont_member_pass_cache')).not.toMatch(/B\+|Legacy Contact/);
  });

  it('displays warnings and action prompt when ICE or FFBC license is missing', async () => {
    vi.mocked(getMemberProfileAction).mockResolvedValue({
      id: 'member-101',
      name: 'Nicolas Bruyère',
      email: 'bruyere.nicolas@gmail.com',
      cotisation2026Status: 'pending',
      ffbcLicenseNumber: undefined,
      iceContactName: undefined,
      iceContactPhone: undefined,
    });

    render(<MemberPassClient />);

    expect(await screen.findByText('Aucun contact ICE renseigné')).toBeInTheDocument();
    expect(screen.getByText('Renseigner mon n° de licence')).toBeInTheDocument();
    expect(screen.getByText('Cotisation en attente')).toBeInTheDocument();
  });

  it('restores member pass data from localStorage when offline', async () => {
    localStorage.setItem(
      'cc_blanmont_member_pass_cache',
      JSON.stringify({
        ...mockProfile,
        name: 'Nicolas Bruyère (Hors-Ligne)',
      })
    );

    // Simulate network failure
    vi.mocked(getMemberProfileAction).mockRejectedValue(new Error('Network error'));

    render(<MemberPassClient />);

    expect(await screen.findByText('Nicolas Bruyère (Hors-Ligne)')).toBeInTheDocument();
    expect(screen.getByText('Hors-Ligne')).toBeInTheDocument();
  });

  it('opens with the Espace membre cartouche and a way back to the profile (#299)', async () => {
    render(<MemberPassClient />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Mon pass membre' })).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Espace membre/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mon profil/ })).toHaveAttribute('href', '/profile');
    for (const term of ['Saison', 'Cotisation', 'Groupe']) {
      expect(screen.getByText(term, { selector: 'dt' })).toBeInTheDocument();
    }
  });

  it('lays out the header actions as two aligned rows on phones, in visual order', async () => {
    render(<MemberPassClient />);

    const back = await screen.findByRole('link', { name: /Mon profil/ });
    // The cartouche's action-row (globals.css) does the phone layout: labelled buttons grow to
    // fill each line, the icon button keeps its square.
    const group = back.parentElement as HTMLElement;
    expect(group).toHaveClass('action-row');

    // DOM order = visual order: « Mon profil » + share icon on the first line, the edit action
    // on the second, so keyboard and screen-reader order match what is seen.
    const controls = Array.from(group.querySelectorAll('a, button'));
    expect(controls.map((c) => c.getAttribute('aria-label') ?? c.textContent?.trim())).toEqual([
      'Mon profil',
      'Partager la carte de membre',
      'Modifier mes coordonnées',
    ]);
    expect(within(group).getByRole('button', { name: 'Partager la carte de membre' })).toHaveClass(
      'flex-none'
    );
  });

  it('prints French copy: role label, long dates, season validity, no internal ID (#300)', async () => {
    vi.mocked(getMemberProfileAction).mockResolvedValue({
      ...mockProfile,
      cotisation2026PaidAt: '2026-01-16',
    });
    vi.spyOn(authContext, 'useAuth').mockReturnValue({
      loginWithReason: vi.fn(),
      user: { ...mockUser, id: 'm-julie-renard-1', role: ['Member'] },
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      logout: vi.fn(),
      updateUser: vi.fn(),
      isAdmin: false,
    });
    render(<MemberPassClient />);

    expect(await screen.findByText('Enregistrée le 16 janvier 2026')).toBeInTheDocument();
    expect(screen.getByText('Membre', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByText('Member')).not.toBeInTheDocument();
    expect(screen.queryByText(/ID Membre/)).not.toBeInTheDocument();
    expect(screen.queryByText(/m-julie/)).not.toBeInTheDocument();
    expect(screen.getByText(/^Valide jusqu’au 31 décembre \d{4}$/)).toBeInTheDocument();
  });
});
