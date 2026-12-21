/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminGalerieClient from '@/app/admin/galerie/AdminGalerieClient';
import type { PhotoAlbum } from '@/app/types';
import { selectValue } from '@/tests/utils/select';

vi.mock('next/image', () => ({
  default: ({
    src,
    alt,
    fill: _fill,
    unoptimized: _unoptimized,
    ...props
  }: { src: string; alt: string; fill?: boolean; unoptimized?: boolean } & Record<
    string,
    unknown
  >) => <img src={src} alt={alt} {...props} />,
}));

vi.mock('sonner', () => ({
  toast: {
    loading: vi.fn().mockReturnValue('toast-123'),
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockAlbums: PhotoAlbum[] = [
  {
    id: 'album-1',
    title: 'Sortie Printemps 2026',
    description: 'Belle sortie en Brabant Wallon',
    year: 2026,
    category: 'Sorties',
    coverUrl: 'https://example.com/cover1.jpg',
    photoCount: 42,
    externalAlbumUrl: 'https://photos.app.goo.gl/album1',
    featured: false,
    createdAt: '2026-03-20T10:00:00.000Z',
  },
  {
    id: 'album-2',
    title: 'Ardennes Weekend',
    description: 'Dénivelé et paysages superbes',
    year: 2025,
    category: 'Ardennes & Stages',
    coverUrl: 'https://example.com/cover2.jpg',
    photoCount: 88,
    externalAlbumUrl: '',
    featured: true,
    createdAt: '2025-05-15T10:00:00.000Z',
  },
];

describe('AdminGalerieClient Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders edition buttons in the actions column for each album', () => {
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);

    const editButtons = screen.getAllByRole('button', { name: /Modifier l'album/i });
    expect(editButtons).toHaveLength(2);

    const deleteButtons = screen.getAllByRole('button', { name: /Supprimer l'album/i });
    expect(deleteButtons).toHaveLength(2);
  });

  it('searches albums without regard to accents', () => {
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);

    // "Dénivelé" only appears in the description of the Ardennes album.
    fireEvent.change(screen.getByLabelText(/Rechercher un album/i), { target: { value: 'denivele' } });
    expect(screen.getAllByText('Ardennes Weekend').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Sortie Printemps 2026')).toHaveLength(0);
  });

  it('opens the edit wizard inline with album data, step by step', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        coverUrl: 'https://lh3.googleusercontent.com/pw/p1',
        images: ['https://lh3.googleusercontent.com/pw/p1', 'https://lh3.googleusercontent.com/pw/p2'],
        photoCount: 2,
      }),
    } as any);
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);

    fireEvent.click(screen.getAllByRole('button', { name: /Modifier l'album/i })[0]);

    // Same page: no dialog, the list is replaced by the wizard.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('heading', { name: /Modifier l’album photo/i })).toBeInTheDocument();

    // Step 1: identity
    expect((screen.getByLabelText(/Titre de l'album/i) as HTMLInputElement).value).toBe(
      'Sortie Printemps 2026'
    );
    expect(
      (screen.getByLabelText(/Description \/ Récit de la sortie/i) as HTMLTextAreaElement).value
    ).toBe('Belle sortie en Brabant Wallon');
    expect((screen.getByLabelText(/Saison \(Année\)/i) as HTMLInputElement).value).toBe('2026');
    expect(selectValue(screen.getByLabelText(/Thème \/ Catégorie/i))).toBe('Sorties');
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    // Step 2: link, cover picked among the album's photos (the current one kept), count
    expect(await screen.findByRole('radio', { name: 'Couverture actuelle' })).toBeChecked();
    expect(screen.queryByLabelText(/URL de l'image de couverture/i)).toBeNull();
    expect((screen.getByLabelText(/Nombre estimé de photos/i) as HTMLInputElement).value).toBe(
      '2'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    // Step 3: publication + save
    expect(
      screen.getByRole('button', { name: /Enregistrer les modifications/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Précédent' }));
    expect(screen.getByLabelText(/Nombre estimé de photos/i)).toBeInTheDocument();
  });

  it('submits PUT and updates the row when the wizard is saved in edit mode', async () => {
    const updatedAlbum: PhotoAlbum = {
      ...mockAlbums[0],
      title: 'Sortie Printemps 2026 — Modifiée',
      photoCount: 50,
    };
    global.fetch = vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () =>
        url === '/api/admin/galerie/resolve'
          ? { coverUrl: 'https://example.com/cover1.jpg', images: [], photoCount: 50 }
          : { success: true, album: updatedAlbum },
    })) as any;

    render(<AdminGalerieClient initialAlbums={mockAlbums} />);
    fireEvent.click(screen.getAllByRole('button', { name: /Modifier l'album/i })[0]);
    fireEvent.change(screen.getByLabelText(/Titre de l'album/i), {
      target: { value: 'Sortie Printemps 2026 — Modifiée' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer les modifications/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/galerie',
        expect.objectContaining({
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: expect.stringContaining('"id":"album-1"'),
        })
      );
    });
    // Wizard closes, the list is back with the new title.
    await waitFor(() =>
      expect(screen.getByText('Sortie Printemps 2026 — Modifiée')).toBeInTheDocument()
    );
    expect(screen.queryByRole('heading', { name: /Modifier l’album photo/i })).toBeNull();
  });

  it('opens the create wizard with blank fields and a Cancel that returns to the list', () => {
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);

    fireEvent.click(screen.getByRole('button', { name: /Nouvel Album/i }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { name: /Ajouter un album photo/i })).toBeInTheDocument();
    expect((screen.getByLabelText(/Titre de l'album/i) as HTMLInputElement).value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('links each album to the internal gallery page, not to the external album', () => {
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);

    const link = screen.getByRole('link', { name: /Voir l’album « Sortie Printemps 2026 »/ });
    expect(link).toHaveAttribute('href', '/galerie?album=album-1');
    expect(link).not.toHaveAttribute('target');
    expect(document.querySelector('a[href*="photos.app.goo.gl"]')).toBeNull();
  });

  it('checks a Google Photos link as soon as it is entered and fills the cover and count', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        coverUrl: 'https://lh3.googleusercontent.com/pw/cover',
        images: ['https://lh3.googleusercontent.com/pw/cover'],
        photoCount: 24,
      }),
    } as any);
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);
    fireEvent.click(screen.getByRole('button', { name: /Nouvel Album/i }));
    fireEvent.change(screen.getByLabelText(/Titre de l'album/i), { target: { value: 'Vers le Cauberg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    const link = screen.getByLabelText(/Lien de l'album/i);
    fireEvent.change(link, { target: { value: 'https://photos.app.goo.gl/TvSEzBN8y1DYFM487' } });
    fireEvent.blur(link);

    expect(await screen.findByText('Album accessible : 24 photos trouvées.')).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith('/api/admin/galerie/resolve', expect.objectContaining({ method: 'POST' }));
    expect(screen.getByRole('radio', { name: 'Photo 1 sur 1' })).toBeChecked();
    expect(screen.queryByLabelText(/URL de l'image de couverture/i)).toBeNull();
    expect((screen.getByLabelText(/Nombre estimé de photos/i) as HTMLInputElement).value).toBe('24');
  });

  it('lets the admin pick the cover among the photos of the pasted Google Photos album (#481)', async () => {
    const photos = [
      'https://lh3.googleusercontent.com/pw/p1',
      'https://lh3.googleusercontent.com/pw/p2',
      'https://lh3.googleusercontent.com/pw/p3',
    ];
    global.fetch = vi.fn().mockImplementation(async (url: string, init: { body: string }) => ({
      ok: true,
      json: async () =>
        url === '/api/admin/galerie/resolve'
          ? { coverUrl: photos[0], images: photos, photoCount: 3 }
          : { success: true, album: { ...mockAlbums[0], ...JSON.parse(init.body), id: 'album-new' } },
    })) as any;
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);
    fireEvent.click(screen.getByRole('button', { name: /Nouvel Album/i }));
    fireEvent.change(screen.getByLabelText(/Titre de l'album/i), { target: { value: 'Vers le Cauberg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    // Without an album link the cover can still be given as an image URL.
    expect(screen.getByLabelText(/URL de l'image de couverture/i)).toBeInTheDocument();
    const link = screen.getByLabelText(/Lien de l'album/i);
    fireEvent.change(link, { target: { value: 'https://photos.app.goo.gl/TvSEzBN8y1DYFM487' } });
    // A Google Photos link replaces the cover URL field.
    expect(screen.queryByLabelText(/URL de l'image de couverture/i)).toBeNull();
    expect(screen.getByText(/Les photos de l'album s'afficheront ici/)).toBeInTheDocument();
    fireEvent.blur(link);

    const third = await screen.findByRole('radio', { name: 'Photo 3 sur 3' });
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Photo 1 sur 3' })).toBeChecked();
    // Thumbnails are small cropped copies, not the originals.
    expect(document.querySelector('img[src="https://lh3.googleusercontent.com/pw/p3=w240-h180-c"]')).not.toBeNull();

    fireEvent.click(third);
    expect(third).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.click(screen.getByRole('button', { name: /Créer l’album/i }));

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/admin/galerie',
        expect.objectContaining({ method: 'POST', body: expect.stringContaining(`"coverUrl":"${photos[2]}"`) })
      )
    );
  });

  it('waits for the album photos before leaving the cover step', async () => {
    const { toast } = await import('sonner');
    global.fetch = vi.fn().mockReturnValue(new Promise(() => {})) as any;
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);
    fireEvent.click(screen.getByRole('button', { name: /Nouvel Album/i }));
    fireEvent.change(screen.getByLabelText(/Titre de l'album/i), { target: { value: 'Vers le Cauberg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    const link = screen.getByLabelText(/Lien de l'album/i);
    fireEvent.change(link, { target: { value: 'https://photos.app.goo.gl/slow' } });
    fireEvent.blur(link);

    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(toast.error).toHaveBeenCalledWith(
      'Patientez : les photos de l’album sont en cours de chargement.'
    );
    expect(screen.getByLabelText(/Lien de l'album/i)).toBeInTheDocument();
  });

  it('keeps the cover URL field for an album hosted elsewhere than Google Photos', () => {
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);
    fireEvent.click(screen.getAllByRole('button', { name: /Modifier l'album/i })[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    expect((screen.getByLabelText(/URL de l'image de couverture/i) as HTMLInputElement).value).toBe(
      'https://example.com/cover2.jpg'
    );
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('reports a broken Google Photos link and stays on the link step', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Album Google Photos inaccessible : vérifiez le lien.' }),
    } as any);
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);
    fireEvent.click(screen.getByRole('button', { name: /Nouvel Album/i }));
    fireEvent.change(screen.getByLabelText(/Titre de l'album/i), { target: { value: 'Vers le Cauberg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    const link = screen.getByLabelText(/Lien de l'album/i);
    fireEvent.change(link, { target: { value: 'https://photos.app.goo.gl/dead' } });
    fireEvent.blur(link);

    expect(await screen.findByText(/Album Google Photos inaccessible/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/URL de l'image de couverture/i), {
      target: { value: 'https://example.com/c.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.getByLabelText(/Lien de l'album/i)).toBeInTheDocument();
  });

  it('shows a placeholder instead of a broken picture when the cover fails to load', () => {
    render(<AdminGalerieClient initialAlbums={mockAlbums} />);

    fireEvent.error(screen.getByAltText('Sortie Printemps 2026'));

    expect(screen.getByRole('img', { name: 'Couverture introuvable' })).toBeInTheDocument();
    expect(screen.queryByAltText('Sortie Printemps 2026')).toBeNull();
  });
});
