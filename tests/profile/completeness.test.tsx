// @vitest-environment jsdom
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const auth = {
  user: { id: 'm1', name: 'Jean Dupont', role: 'member', phone: '+32 470 00 00 00' },
  isAuthenticated: true,
  isLoading: false,
  updateUser: vi.fn(),
};
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../app/context/AuthContext', () => ({ useAuth: () => auth }));

const getMemberProfileAction = vi.fn();
vi.mock('@/app/actions', () => ({
  updateProfilePhotoAction: vi.fn(),
  getMemberProfileAction: () => getMemberProfileAction(),
  updateMemberEmergencyAction: vi.fn(),
}));
vi.mock('@/app/context/GroupLabelsContext', () => ({
  useGroupLabels: () => ({ fullName: (g: string) => g }),
}));
vi.mock('react-easy-crop', () => ({ default: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn(), warning: vi.fn() } }));

import ProfilePage from '@/app/profile/page';
import { ProfileCompletenessCard } from '@/app/components/profile/ProfileCompletenessCard';
import { profileCompleteness } from '@/app/lib/profile-completeness';

describe('/profile « Profil complété »', () => {
  it('shows n/6 with a graduated bar and links each missing field to its input', async () => {
    getMemberProfileAction.mockResolvedValue({ ffbcLicenseNumber: '2026-B-1', preferredGroup: 'A' });
    render(<ProfilePage />);

    await waitFor(() => expect(screen.getByText('Profil complété', { selector: 'span' })).toBeInTheDocument());
    // phone (from the session), licence and group are there; photo, ICE and relationship are not.
    expect(screen.getByText('3/6')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Profil complété' })).toHaveAttribute('aria-valuenow', '3');

    const iceLink = screen.getByRole('link', { name: /Contact d’urgence \(ICE\)/ });
    expect(screen.getByRole('link', { name: /Photo de profil/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Lien de parenté du contact ICE/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Licence FFBC/ })).toBeNull();

    fireEvent.click(iceLink);
    const input = await screen.findByLabelText('Nom du contact ICE *');
    await waitFor(() => expect(document.activeElement).toBe(input));
  });

  it('opens the photo picker from the photo link', async () => {
    getMemberProfileAction.mockResolvedValue({});
    render(<ProfilePage />);
    const link = await screen.findByRole('link', { name: /Photo de profil/ });
    const picker = document.getElementById('profile-field-photo') as HTMLInputElement;
    const click = vi.spyOn(picker, 'click');
    fireEvent.click(link);
    expect(click).toHaveBeenCalled();
  });

  it('says everything is filled in at 6/6', () => {
    render(
      <ProfileCompletenessCard
        completeness={profileCompleteness({
          photoUrl: 'x',
          phone: '1',
          iceContactName: 'M',
          iceContactPhone: '2',
          iceRelationship: 'Conjointe',
          ffbcLicenseNumber: 'L',
          preferredGroup: 'A',
        })}
        onFix={vi.fn()}
      />
    );
    expect(screen.getByText('6/6')).toBeInTheDocument();
    expect(screen.getByText(/Tout est renseigné/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
