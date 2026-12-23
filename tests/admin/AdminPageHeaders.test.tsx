/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminSettingsPage from '@/app/admin/settings/page';
import AdminEquipementsPage from '@/app/admin/equipements/page';
import MemberPhotosManager from '@/app/admin/members/photos/MemberPhotosManager';
import AdminHeroPage from '@/app/admin/hero/page';
import AdminGalerieClient from '@/app/admin/galerie/AdminGalerieClient';
import { Member, PhotoAlbum } from '@/app/types';
import { DEFAULT_HERO_SETTINGS } from '@/app/constants/hero';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/app/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'light',
    resolvedTheme: 'light',
    setTheme: vi.fn(),
  }),
}));

vi.mock('@/app/admin/components/tours/adminTours', () => ({
  useAdminTours: () => ({
    startEquipementsTour: vi.fn(),
  }),
}));

vi.mock('@/app/hooks/useImageUpload', () => ({
  useImageUpload: () => ({
    uploadImage: vi.fn(),
    isUploading: false,
    progress: 0,
  }),
}));

const mockMembers: Member[] = [
  {
    bio: '',
    id: 'm-1',
    name: 'Jérôme Galle',
    email: 'jerome@example.com',
    role: ['Traceur'],
    photoUrl: 'https://example.com/photo.jpg',
  },
];

const mockAlbums: PhotoAlbum[] = [
  {
    id: 'album-1',
    title: 'Sortie Printemps 2026',
    description: 'Belle sortie en Brabant Wallon',
    year: 2026,
    category: 'Sorties',
    coverUrl: 'https://example.com/cover.jpg',
    photoCount: 42,
    featured: true,
    createdAt: '2026-04-12T10:00:00Z',
  },
];

describe('Standardized AdminPageHeader across Admin Surfaces', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/admin/equipements')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve([]),
        } as Response);
      }
      if (url.includes('/api/admin/hero')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(DEFAULT_HERO_SETTINGS),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({}),
      } as Response);
    });
  });

  it('renders standard SheetHeader cartouche on Settings page', () => {
    render(<AdminSettingsPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: /^Paramètres$/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Configuration/i)).toBeInTheDocument();
    // The section icon leads the title; no chip repeating the sheet name.
    expect(screen.queryByText(/Administration · Configuration/i)).toBeNull();
    // The topbar already opens the public site: no second link in the settings bar.
    expect(screen.queryByRole('link', { name: /Voir le site public/i })).toBeNull();
  });

  it('keeps the theme selector and the feedback settings, cuts the reference blocks to one card', () => {
    const { container } = render(<AdminSettingsPage />);

    // The real controls stay: the theme selector band (its cards render once the theme is mounted,
    // which the mocked context leaves out) and the « Retours visuels » settings.
    expect(screen.getByRole('heading', { level: 2, name: 'Apparence' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Retours visuels' })).toBeInTheDocument();
    // The live preview and the brand chart (reference text, not settings) are gone.
    expect(screen.queryByText(/Aperçu en direct/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bouton primaire' })).toBeNull();
    expect(screen.queryByText(/Charte Graphique/i)).toBeNull();
    // One « Repères du club » card keeps the tour targets.
    expect(screen.getByRole('heading', { level: 2, name: 'Repères du club' })).toBeInTheDocument();
    expect(container.querySelector('#settings-theme-section')).not.toBeNull();
    expect(container.querySelector('#settings-club-identity-section')).not.toBeNull();
    expect(container.querySelector('#settings-federation-section')).not.toBeNull();
    expect(container.querySelector('[class*="bg-gradient"]')).toBeNull();
  });

  it('renders standard SheetHeader cartouche on Equipements page', async () => {
    render(<AdminEquipementsPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: /^Équipements Club$/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Boutique Gobik/i)).toBeInTheDocument();
    // The badge that repeated the title is gone: the catalogue is the band under the command bar.
    expect(screen.getByRole('heading', { level: 2, name: /Catalogue officiel/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ajouter un équipement/i })).toBeInTheDocument();
  });

  it('renders standard SheetHeader cartouche on MemberPhotosManager page', () => {
    render(<MemberPhotosManager initialMembers={mockMembers} />);

    expect(
      screen.getByRole('heading', { level: 1, name: /^Portraits & Cadrage$/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Portraits & Cadrage/i)).toBeInTheDocument();
    // Key figure in the command bar legend instead of a chip repeating the title.
    expect(screen.getByText('Portraits')).toBeInTheDocument();
    expect(screen.queryByText(/Cadrage & Portraits/i)).toBeNull();
    expect(screen.getByRole('link', { name: /Annuaire Membres/i })).toBeInTheDocument();
  });

  it('lists every member when nobody has a portrait yet (#295)', () => {
    const noPhoto = mockMembers.map((m) => ({ ...m, photoUrl: '' }));
    render(<MemberPhotosManager initialMembers={noPhoto} />);

    expect(screen.queryByText('Aucun membre trouvé')).toBeNull();
    expect(screen.getByRole('button', { name: new RegExp(`^Tous ${noPhoto.length}$`) })).toBeInTheDocument();
    expect(screen.getAllByText(noPhoto[0].name).length).toBeGreaterThan(0);
  });

  it('renders standard SheetHeader cartouche on Hero page', async () => {
    render(<AdminHeroPage />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /^Bannière Accueil$/i })
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/Feuille · Bannière Accueil/i)).toBeInTheDocument();
    // Save state in the command bar legend (the « Page d'Accueil » badge repeated the title).
    expect(screen.getByText(/Publié sur l’accueil/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rétablir défaut/i })).toBeInTheDocument();
  });

  it('renders standard SheetHeader cartouche on Galerie page', () => {
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);

    expect(
      screen.getByRole('heading', { level: 1, name: /^Galeries Photos$/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Feuille · Galeries Photos/i)).toBeInTheDocument();
    // The album count moved from the badge to the command bar legend.
    expect(screen.getByText('Albums', { selector: 'dt' }).nextElementSibling?.textContent).toBe('1');
    expect(screen.getByRole('button', { name: /Nouvel Album/i })).toBeInTheDocument();
  });
});
