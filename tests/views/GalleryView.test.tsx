/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { PhotoAlbum } from '@/app/types';

// jsdom lacks matchMedia. The reader asks for reduced motion so reveals, counters and the print fan show their end state.
vi.hoisted(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
});

vi.mock('next/image', () => ({
  // A custom loader is called at 800 px, a common card width, as next/image would for one candidate.
  default: ({ src, alt, fill: _fill, unoptimized: _u, priority: _p, loader, ...props }: any) => (
    <img src={loader ? loader({ src, width: 800 }) : src} alt={alt} {...props} />
  ),
}));

import GalleryView from '@/app/galerie/GalleryView';
import { pick, selectValue } from '@/tests/utils/select';
import { PHOTO_BATCH } from '@/app/galerie/AlbumDialog';
import { SLIDESHOW_SECONDS } from '@/app/galerie/Lightbox';

const G = 'https://lh3.googleusercontent.com/pw/';

const mockAlbums: PhotoAlbum[] = [
  {
    id: 'alb-1',
    title: 'Sortie Ardennaise - Liège Bastogne Liège',
    description: 'Une superbe boucle dans les vallées ardennaises.',
    year: 2026,
    category: 'Ardennes & Stages',
    coverUrl: `${G}cover-1`,
    externalAlbumUrl: 'https://photos.google.com/album-1',
    photoCount: 42,
    featured: true,
    createdAt: '2026-05-10T10:00:00Z',
    images: [`${G}photo-1`, `${G}photo-2`, `${G}photo-3`],
  },
  {
    id: 'alb-2',
    title: 'La Blanmontoise Printanière',
    description: 'Ouverture officielle de la saison sur nos routes brabançonnes.',
    year: 2025,
    category: 'Sorties',
    coverUrl: 'https://images.unsplash.com/photo-4.jpg',
    photoCount: 18,
    featured: false,
    createdAt: '2025-04-12T08:00:00Z',
    images: ['https://images.unsplash.com/photo-4.jpg'],
  },
  {
    id: 'alb-3',
    title: 'Souper de Gala et Remise des Trophées',
    description: 'Célébration des lauréats du Carré Vert.',
    year: 2024,
    category: 'Événements',
    coverUrl: 'https://images.unsplash.com/photo-5.jpg',
    photoCount: 30,
    featured: false,
    createdAt: '2024-11-20T19:00:00Z',
    images: ['https://images.unsplash.com/photo-5.jpg'],
  },
];

const grid = (): HTMLElement => screen.getByTestId('album-grid');

const openFirstAlbum = (): void => {
  fireEvent.click(within(grid()).getAllByRole('button', { name: /Explorer/i })[0]);
};

const openFirstPhoto = (): void => {
  openFirstAlbum();
  fireEvent.click(screen.getAllByAltText(/Photo 1$/i)[0]);
};

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/galerie');
  window.localStorage.clear();
});

describe('GalleryView Component (app/galerie/GalleryView.tsx)', () => {
  it('does not repeat the cartouche figures in a second stats strip (#308)', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);

    expect(screen.queryByText('Clichés numérisés')).toBeNull();
    expect(screen.queryByText('Chroniques & albums')).toBeNull();
    expect(screen.queryByLabelText('Télémétrie photographique')).toBeNull();
  });

  it('renders album cards with title, tags, and photo count', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);
    const plates = within(grid());

    expect(plates.getByText('Sortie Ardennaise - Liège Bastogne Liège')).toBeDefined();
    expect(plates.getByText('La Blanmontoise Printanière')).toBeDefined();
    expect(plates.getByText('Souper de Gala et Remise des Trophées')).toBeDefined();

    expect(plates.getByText('42 photos')).toBeDefined();
    expect(plates.getByText('18 photos')).toBeDefined();
    expect(plates.getByText('À la Une')).toBeDefined();
  });

  it('keeps the photo count out of the badge row and pluralises it (#307)', () => {
    render(<GalleryView initialAlbums={[{ ...mockAlbums[1], photoCount: 1 }]} />);

    const count = screen.getByText('1 photo');
    expect(count.closest('div')?.className).toContain('bottom-2.5');
  });

  it('asks Google Photos for a card-sized cover instead of its 512 px default', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);
    const cover = within(grid()).getByAltText('Sortie Ardennaise - Liège Bastogne Liège');
    // The loader turns each next/image width into a Google Photos `=w<width>` address.
    expect(cover).toHaveAttribute('src', `${G}cover-1=w800`);
    // Other hosts are left alone.
    expect(within(grid()).getByAltText('La Blanmontoise Printanière').getAttribute('src')).toBe('https://images.unsplash.com/photo-4.jpg');
  });

  it('filters albums by search input', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);

    const searchInput = screen.getByPlaceholderText(/Rechercher une sortie/i);
    fireEvent.change(searchInput, { target: { value: 'Ardennaise' } });

    expect(screen.getByText('Sortie Ardennaise - Liège Bastogne Liège')).toBeDefined();
    expect(screen.queryByText('La Blanmontoise Printanière')).toBeNull();
    expect(screen.queryByText('Souper de Gala et Remise des Trophées')).toBeNull();
  });

  it('searches without accents and with several words in any order', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);
    const searchInput = screen.getByPlaceholderText(/Rechercher une sortie/i);

    fireEvent.change(searchInput, { target: { value: 'liege bastogne' } });
    expect(screen.getByText('Sortie Ardennaise - Liège Bastogne Liège')).toBeDefined();
    expect(screen.queryByText('La Blanmontoise Printanière')).toBeNull();

    fireEvent.change(searchInput, { target: { value: 'trophees gala' } });
    expect(screen.getByText('Souper de Gala et Remise des Trophées')).toBeDefined();
    expect(screen.queryByText('Sortie Ardennaise - Liège Bastogne Liège')).toBeNull();
  });

  it('clears the search with Escape and focuses it with « / »', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);
    const searchInput = screen.getByPlaceholderText(/Rechercher une sortie/i);

    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(searchInput);

    fireEvent.change(searchInput, { target: { value: 'Gala' } });
    fireEvent.keyDown(searchInput, { key: 'Escape' });
    expect(searchInput).toHaveValue('');
    expect(screen.getByText('La Blanmontoise Printanière')).toBeDefined();
  });

  it('filters albums by season', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);

    const season2025Button = screen.getByRole('button', { name: /2025/i });
    fireEvent.click(season2025Button);

    expect(season2025Button).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Sortie Ardennaise - Liège Bastogne Liège')).toBeNull();
    expect(screen.getByText('La Blanmontoise Printanière')).toBeDefined();
    expect(screen.queryByText('Souper de Gala et Remise des Trophées')).toBeNull();
  });

  it('filters albums by category', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);

    const eventCategoryButton = screen.getByRole('button', { name: /Événements/i });
    fireEvent.click(eventCategoryButton);

    expect(eventCategoryButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Sortie Ardennaise - Liège Bastogne Liège')).toBeNull();
    expect(screen.queryByText('La Blanmontoise Printanière')).toBeNull();
    expect(screen.getByText('Souper de Gala et Remise des Trophées')).toBeDefined();
  });

  it('marks the chosen season and theme chips as pressed', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);

    const season = screen.getByRole('button', { name: /2025/i });
    expect(season).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(season);
    expect(season).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Toutes les saisons/i })).toHaveAttribute('aria-pressed', 'false');
  });

  it('on phone, puts seasons and themes in a « Filtres » drawer that shows the result count', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);

    fireEvent.click(screen.getByRole('button', { name: /^Filtres/i }));
    const drawer = screen.getByRole('dialog', { name: 'Filtres' });

    // Chips wrap in the drawer (nothing to swipe sideways).
    const drawerSeason = within(drawer).getByRole('button', { name: /2025/i });
    expect(drawerSeason.parentElement?.className).toContain('flex-wrap');

    expect(within(drawer).getByRole('button', { name: 'Voir 3 albums' })).toBeDefined();
    fireEvent.click(drawerSeason);
    expect(within(drawer).getByRole('button', { name: 'Voir 1 album' })).toBeDefined();

    // The trigger counts the active facets.
    // (the page behind the open dialog is inert, hence `hidden: true`)
    expect(screen.getByRole('button', { name: /^Filtres\s*\(1 actif\)$/, hidden: true })).toBeDefined();

    fireEvent.click(within(drawer).getByRole('button', { name: 'Effacer' }));
    expect(within(drawer).getByRole('button', { name: 'Voir 3 albums' })).toBeDefined();
  });

  it('resets filters when clicking reset button', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);

    const searchInput = screen.getByPlaceholderText(/Rechercher une sortie/i);
    fireEvent.change(searchInput, { target: { value: 'NonExistentTitle' } });

    expect(screen.getByText(/Aucun album ne correspond à votre recherche/i)).toBeDefined();

    const resetButton = screen.getByRole('button', { name: /Voir tous les albums/i });
    fireEvent.click(resetButton);

    expect(within(grid()).getByText('Sortie Ardennaise - Liège Bastogne Liège')).toBeDefined();
  });

  it('sorts the albums with the searchable « Trier » list', () => {
    render(<GalleryView initialAlbums={mockAlbums} />);
    const titles = (): string[] => within(grid()).getAllByRole('heading').map((h) => h.textContent ?? '');
    const sort = screen.getByRole('combobox', { name: 'Trier les albums' });

    expect(selectValue(sort)).toBe('recent');
    expect(titles()[0]).toMatch(/Liège Bastogne Liège/);

    pick(sort, 'oldest');
    expect(selectValue(sort)).toBe('oldest');
    expect(titles()[0]).toMatch(/Souper de Gala/);

    pick(sort, 'photos');
    // 42, 30 then 18 photos.
    const [first, second, third] = titles();
    expect(first).toMatch(/Liège Bastogne Liège/);
    expect(second).toMatch(/Souper de Gala/);
    expect(third).toMatch(/Blanmontoise Printanière/);
  });

  it('lays the next plates on demand', () => {
    const many: PhotoAlbum[] = Array.from({ length: 20 }, (_, i) => ({
      ...mockAlbums[1],
      id: `many-${i}`,
      title: `Sortie numéro ${i + 1}`,
      createdAt: `2025-01-${String(i + 1).padStart(2, '0')}T08:00:00Z`,
    }));
    render(<GalleryView initialAlbums={many} isAuthenticated />);

    expect(within(grid()).getAllByRole('button', { name: /Explorer/i })).toHaveLength(18);
    fireEvent.click(screen.getByRole('button', { name: /Afficher plus d'albums \(2 restants\)/i }));
    expect(within(grid()).getAllByRole('button', { name: /Explorer/i })).toHaveLength(20);
    expect(screen.queryByRole('button', { name: /Afficher plus d'albums/i })).toBeNull();
  });

  describe('À la Une', () => {
    it('shows the featured albums on a reel that opens them', () => {
      render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);

      const reel = screen.getByRole('list', { name: 'Albums à la une' });
      expect(screen.getByRole('heading', { level: 2, name: 'À la Une' })).toBeDefined();
      expect(within(reel).getAllByRole('listitem')).toHaveLength(1);

      fireEvent.click(within(reel).getByRole('button', { name: /Sortie Ardennaise/i }));
      expect(screen.getByRole('dialog', { name: /Sortie Ardennaise - Liège Bastogne Liège/i })).toBeDefined();
    });

    it('steps aside while a filter is on', () => {
      render(<GalleryView initialAlbums={mockAlbums} />);
      fireEvent.click(screen.getByRole('button', { name: /2025/i }));
      expect(screen.queryByRole('list', { name: 'Albums à la une' })).toBeNull();
    });

    it('is not printed when no album is featured', () => {
      render(<GalleryView initialAlbums={mockAlbums.map((a) => ({ ...a, featured: false }))} />);
      expect(screen.queryByRole('heading', { name: 'À la Une' })).toBeNull();
    });
  });

  describe('Album cover flip book', () => {
    it('leafs through the first photos of an album the reader may open', () => {
      render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
      const card = within(grid()).getByText('Sortie Ardennaise - Liège Bastogne Liège').closest('article')!;

      expect(card.querySelectorAll('img')).toHaveLength(1);
      fireEvent.pointerEnter(card, { pointerType: 'mouse' });
      // cover + the three photos
      expect(card.querySelectorAll('img')).toHaveLength(4);
      expect(card.querySelector(`img[src="${G}photo-2=w800"]`)).not.toBeNull();
    });

    it('never fetches the photos of a locked album', () => {
      render(<GalleryView initialAlbums={[{ ...mockAlbums[0], isPublic: false }]} isAuthenticated={false} />);
      const card = within(grid()).getByText('Sortie Ardennaise - Liège Bastogne Liège').closest('article')!;

      fireEvent.pointerEnter(card, { pointerType: 'mouse' });
      expect(card.querySelectorAll('img')).toHaveLength(1);
    });
  });

  it('opens and closes album detail modal (planche contact) when authenticated', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated={true} />);

    openFirstAlbum();

    // Modal opens with album title as aria-labelledby
    expect(screen.getByRole('dialog', { name: /Sortie Ardennaise - Liège Bastogne Liège/i })).toBeDefined();
    expect(screen.getByText('Cliquez sur une photo pour l\'agrandir en plein écran :')).toBeDefined();

    // Close button
    fireEvent.click(screen.getByRole('button', { name: /Fermer l'album/i }));

    expect(screen.queryByText('Cliquez sur une photo pour l\'agrandir en plein écran :')).toBeNull();
  });

  it('closes the album when the browser closes its dialog (Esc, back gesture, click outside)', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
    openFirstAlbum();

    fireEvent(screen.getByRole('dialog'), new Event('close'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the open album in the address, and drops it on close', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);

    openFirstAlbum();
    expect(window.location.search).toBe('?album=alb-1');

    fireEvent.click(screen.getByRole('button', { name: /Fermer l'album/i }));
    expect(window.location.search).toBe('');
  });

  it('switches the sheet between mosaic and numbered contact sheet, and remembers the choice', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
    openFirstAlbum();

    const mosaic = screen.getByRole('button', { name: 'Mosaïque' });
    const contact = screen.getByRole('button', { name: 'Planche contact' });
    expect(mosaic).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('n° 01')).toBeNull();

    fireEvent.click(contact);
    expect(contact).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('n° 01')).toBeDefined();
    expect(window.localStorage.getItem('blanmont:galerie:view')).toBe('contact');
  });

  it('develops each print once it has arrived', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
    openFirstAlbum();

    const print = screen.getAllByAltText(/Photo 1$/i)[0];
    const tile = print.closest('button')!;
    expect(tile).not.toHaveAttribute('data-loaded');
    fireEvent.load(print);
    expect(tile).toHaveAttribute('data-loaded');
  });

  it('lays a large album in batches', () => {
    const images = Array.from({ length: PHOTO_BATCH + 25 }, (_, i) => `${G}big-${i}`);
    render(<GalleryView initialAlbums={[{ ...mockAlbums[0], images }]} isAuthenticated />);
    openFirstAlbum();

    expect(screen.getAllByRole('button', { name: /^Agrandir la photo/ })).toHaveLength(PHOTO_BATCH);
    fireEvent.click(screen.getByRole('button', { name: /Afficher les clichés suivants \(25 restants\)/ }));
    expect(screen.getAllByRole('button', { name: /^Agrandir la photo/ })).toHaveLength(PHOTO_BATCH + 25);
  });

  it('opens fullscreen lightbox when clicking a contact sheet photo when authenticated', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated={true} />);

    openFirstPhoto();

    // Lightbox opens
    expect(screen.getByRole('dialog', { name: /Visionneuse plein écran/i })).toBeDefined();
    expect(screen.getByText(/Photo 1 sur 3/i)).toBeDefined();

    // Next button
    fireEvent.click(screen.getByRole('button', { name: /Photo suivante/i }));
    expect(screen.getByText(/Photo 2 sur 3/i)).toBeDefined();

    // Close button
    fireEvent.click(screen.getByRole('button', { name: /Fermer la visionneuse/i }));
    expect(screen.queryByRole('dialog', { name: /Visionneuse plein écran/i })).toBeNull();
    // The album stays open underneath.
    expect(screen.getByRole('dialog', { name: /Sortie Ardennaise/i })).toBeDefined();
  });

  it('shows the photo in full size over the print already loaded', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
    openFirstPhoto();

    const viewer = screen.getByRole('dialog', { name: /Visionneuse plein écran/i });
    expect(within(viewer).getByAltText('Sortie Ardennaise - Liège Bastogne Liège - Photo 1')).toHaveAttribute(
      'src',
      `${G}photo-1=w2048`
    );
    expect(viewer.querySelector(`img[src="${G}photo-1=w480"]`)).not.toBeNull();
    expect(within(viewer).getByText(/Développement de la photo/)).toBeDefined();
  });

  it('moves through the photos with the keyboard and the film strip, wrapping at the ends', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
    openFirstPhoto();
    const viewer = screen.getByRole('dialog', { name: /Visionneuse plein écran/i });

    fireEvent.keyDown(viewer, { key: 'ArrowLeft' });
    expect(screen.getByText(/Photo 3 sur 3/i)).toBeDefined();
    fireEvent.keyDown(viewer, { key: 'ArrowRight' });
    expect(screen.getByText(/Photo 1 sur 3/i)).toBeDefined();
    fireEvent.keyDown(viewer, { key: 'End' });
    expect(screen.getByText(/Photo 3 sur 3/i)).toBeDefined();
    fireEvent.keyDown(viewer, { key: 'Home' });
    expect(screen.getByText(/Photo 1 sur 3/i)).toBeDefined();

    fireEvent.click(within(viewer).getByRole('button', { name: 'Aller à la photo 2' }));
    expect(screen.getByText(/Photo 2 sur 3/i)).toBeDefined();
    expect(within(viewer).getByRole('button', { name: 'Aller à la photo 2' })).toHaveAttribute('aria-current', 'true');
    expect(window.location.search).toBe('?album=alb-1&photo=2');
  });

  it('closes the viewer when the browser closes its dialog, and keeps the album open', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
    openFirstPhoto();

    fireEvent(screen.getByRole('dialog', { name: /Visionneuse plein écran/i }), new Event('close'));
    expect(screen.queryByRole('dialog', { name: /Visionneuse plein écran/i })).toBeNull();
    expect(screen.getByRole('dialog', { name: /Sortie Ardennaise/i })).toBeDefined();
    expect(window.location.search).toBe('?album=alb-1');
  });

  describe('Videos', () => {
    const clip = `${G}clip-2`;
    const withVideo: PhotoAlbum[] = [{ ...mockAlbums[0], videos: [clip], images: [`${G}photo-1`, clip, `${G}photo-3`] }];
    const openVideo = (): HTMLElement => {
      render(<GalleryView initialAlbums={withVideo} isAuthenticated />);
      openFirstPhoto();
      fireEvent.click(screen.getByRole('button', { name: /Photo suivante/i }));
      return screen.getByRole('dialog', { name: /Visionneuse plein écran/i });
    };

    it('plays a video of the album in the browser’s player, 720p then 360p, over its poster', () => {
      const viewer = openVideo();
      const player = viewer.querySelector('video') as HTMLVideoElement;
      expect(player).not.toBeNull();
      expect(player.controls).toBe(true);
      expect(player.getAttribute('preload')).toBe('metadata');
      expect([...player.querySelectorAll('source')].map((source) => source.getAttribute('src'))).toEqual([
        `${clip}=m22#t=0.001`,
        `${clip}=m18#t=0.001`,
      ]);
      // The poster of the contact sheet holds the place, no still in full size on top of the video.
      expect(viewer.querySelector(`img[src="${clip}=w480"]`)).not.toBeNull();
      expect(viewer.querySelector(`img[src="${clip}=w2048"]`)).toBeNull();
      expect(within(viewer).getByText(/Chargement de la vidéo/)).toBeDefined();
      expect(within(viewer).getByText('Vidéo 2 sur 3')).toBeDefined();
      expect(within(viewer).getByRole('button', { name: 'Aller à la vidéo 2' })).toBeDefined();
      expect(within(viewer).getByRole('button', { name: 'Aller à la photo 1' })).toBeDefined();
    });

    it('shows the video once its metadata arrived, at its own ratio', () => {
      const viewer = openVideo();
      const player = viewer.querySelector('video') as HTMLVideoElement;
      expect(player.className).toContain('opacity-0');
      Object.defineProperty(player, 'videoWidth', { value: 720 });
      Object.defineProperty(player, 'videoHeight', { value: 1280 });
      fireEvent.loadedMetadata(player);
      expect(player.className).toContain('opacity-100');
      expect(within(viewer).queryByText(/Chargement de la vidéo/)).toBeNull();
      expect((viewer.querySelector('[data-viewer-photo]') as HTMLElement).style.getPropertyValue('--ratio')).toBe(String(720 / 1280));
    });

    it('keeps photos as stills with their zoom, and drops the zoom on a video', () => {
      render(<GalleryView initialAlbums={withVideo} isAuthenticated />);
      openFirstPhoto();
      const viewer = screen.getByRole('dialog', { name: /Visionneuse plein écran/i });
      expect(viewer.querySelector('video')).toBeNull();
      expect(within(viewer).getByRole('button', { name: 'Zoomer' })).toBeDefined();
      expect(within(viewer).getByRole('button', { name: 'Partager cette photo' })).toBeDefined();

      fireEvent.click(within(viewer).getByRole('button', { name: /Photo suivante/i }));
      expect(within(viewer).queryByRole('button', { name: 'Zoomer' })).toBeNull();
      expect(within(viewer).getByRole('button', { name: 'Partager cette vidéo' })).toBeDefined();
    });

    it('leaves the arrows to the focused player and still steps with the buttons', () => {
      const viewer = openVideo();
      const player = viewer.querySelector('video') as HTMLVideoElement;
      fireEvent.keyDown(player, { key: 'ArrowRight' });
      expect(within(viewer).getByText('Vidéo 2 sur 3')).toBeDefined();
      fireEvent.keyDown(viewer, { key: 'ArrowRight' });
      expect(within(viewer).getByText('Photo 3 sur 3')).toBeDefined();
    });

    it('says so, with a way out, when Google serves the video to nobody', () => {
      const viewer = openVideo();
      const sources = viewer.querySelectorAll('video source');
      fireEvent.error(sources[sources.length - 1]);
      expect(viewer.querySelector('video')).toBeNull();
      expect(within(viewer).getByText(/Cette vidéo ne se lit pas ici/)).toBeDefined();
      expect(within(viewer).getAllByRole('link', { name: /Google Photos/ }).length).toBeGreaterThan(0);
    });

    it('stops the slideshow on a video instead of stepping past it', () => {
      vi.useFakeTimers();
      try {
        render(<GalleryView initialAlbums={withVideo} isAuthenticated />);
        openFirstAlbum();
        fireEvent.click(screen.getByRole('button', { name: 'Diaporama' }));
        act(() => {
          vi.advanceTimersByTime(SLIDESHOW_SECONDS * 1000);
        });
        const viewer = screen.getByRole('dialog', { name: /Visionneuse plein écran/i });
        expect(within(viewer).getByText('Vidéo 2 sur 3')).toBeDefined();
        act(() => {
          vi.advanceTimersByTime(SLIDESHOW_SECONDS * 3000);
        });
        expect(within(viewer).getByText('Vidéo 2 sur 3')).toBeDefined();
        expect(within(viewer).getByRole('button', { name: 'Diaporama' })).toBeDefined();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('Slideshow', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('starts from the album sheet, steps on a timer and pauses on request', () => {
      vi.useFakeTimers();
      render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
      openFirstAlbum();

      fireEvent.click(screen.getByRole('button', { name: 'Diaporama' }));
      expect(screen.getByText(/Photo 1 sur 3/i)).toBeDefined();

      act(() => {
        vi.advanceTimersByTime(SLIDESHOW_SECONDS * 1000);
      });
      expect(screen.getByText(/Photo 2 sur 3/i)).toBeDefined();

      const viewer = screen.getByRole('dialog', { name: /Visionneuse plein écran/i });
      fireEvent.click(within(viewer).getByRole('button', { name: 'Pause' }));
      act(() => {
        vi.advanceTimersByTime(SLIDESHOW_SECONDS * 3000);
      });
      expect(screen.getByText(/Photo 2 sur 3/i)).toBeDefined();
      expect(within(viewer).getByRole('button', { name: 'Diaporama' })).toBeDefined();
    });

    it('stops when the reader steps by hand', () => {
      vi.useFakeTimers();
      render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
      openFirstAlbum();
      fireEvent.click(screen.getByRole('button', { name: 'Diaporama' }));

      fireEvent.click(screen.getByRole('button', { name: /Photo suivante/i }));
      act(() => {
        vi.advanceTimersByTime(SLIDESHOW_SECONDS * 2000);
      });
      expect(screen.getByText(/Photo 2 sur 3/i)).toBeDefined();
    });
  });

  describe('Privacy & Member access control', () => {
    const mixedAlbums: PhotoAlbum[] = [
      {
        ...mockAlbums[0],
        id: 'priv-1',
        title: 'Sortie Privée Peloton',
        isPublic: false,
      },
      {
        ...mockAlbums[1],
        id: 'pub-1',
        title: 'Album Public Découverte',
        isPublic: true,
      },
    ];

    it('shows a lock in place of a cover the server withheld', () => {
      const withheld = { ...mixedAlbums[0], featured: true, coverUrl: '', images: [] };
      render(<GalleryView initialAlbums={[withheld]} isAuthenticated={false} />);
      // Once on the featured plate, once on the card, and no picture without an address.
      expect(screen.getAllByText('Photos réservées aux membres')).toHaveLength(2);
      expect(document.querySelectorAll('img:not([src]), img[src=""]')).toHaveLength(0);
    });

    it('displays privacy banner and member lock badges when unauthenticated', () => {
      render(<GalleryView initialAlbums={mixedAlbums} isAuthenticated={false} />);
      const plates = within(grid());

      // Privacy banner should be present
      expect(screen.getByText(/Archives photographiques réservées aux membres/i)).toBeDefined();
      expect(screen.getByRole('link', { name: /Connexion membre/i })).toHaveAttribute(
        'href',
        '/login?redirect=/galerie'
      );

      // Private album should have "Membres" badge and "Accès membre" button
      expect(plates.getByText('Sortie Privée Peloton')).toBeDefined();
      expect(plates.getByText('Membres')).toBeDefined();
      expect(plates.getByRole('button', { name: /Accès membre/i })).toBeDefined();
      // …and its login link brings the member back to that album.
      expect(plates.getByRole('link', { name: /Connexion/i })).toHaveAttribute(
        'href',
        '/login?redirect=%2Fgalerie%3Falbum%3Dpriv-1'
      );

      // Public album should have "Public" badge and "Explorer" button
      expect(plates.getByText('Album Public Découverte')).toBeDefined();
      expect(plates.getByText('Public')).toBeDefined();
      expect(plates.getByRole('button', { name: /Explorer/i })).toBeDefined();
    });

    it('restricts contact sheet and displays locked message when clicking a private album while unauthenticated', () => {
      render(<GalleryView initialAlbums={mixedAlbums} isAuthenticated={false} />);

      const privateBtn = screen.getByRole('button', { name: /Accès membre/i });
      fireEvent.click(privateBtn);

      // Modal opens with lock notice
      expect(screen.getByText(/Album réservé aux membres connectés/i)).toBeDefined();
      expect(
        screen.getByText(/Les photographies et souvenirs de cette sortie sont réservés aux cyclistes adhérents/i)
      ).toBeDefined();
      expect(screen.getByRole('link', { name: /Se connecter pour voir les photos/i })).toHaveAttribute(
        'href',
        '/login?redirect=%2Fgalerie%3Falbum%3Dpriv-1'
      );

      // Private photos contact sheet instructions must NOT be present, nor any print of the album
      expect(screen.queryByText(/Cliquez sur une photo pour l'agrandir en plein écran/i)).toBeNull();
      expect(screen.queryAllByAltText(/Sortie Privée Peloton - Photo/)).toHaveLength(0);
      expect(screen.queryByRole('button', { name: 'Diaporama' })).toBeNull();
    });

    it('hides privacy banner and allows exploring all albums when authenticated', () => {
      render(<GalleryView initialAlbums={mixedAlbums} isAuthenticated={true} />);

      // Privacy banner should NOT be present
      expect(screen.queryByText(/Archives photographiques réservées aux membres/i)).toBeNull();

      // All albums have explorer buttons
      const explorerButtons = within(grid()).getAllByRole('button', { name: /Explorer/i });
      expect(explorerButtons.length).toBe(2);

      // Opening private album allows viewing photos
      fireEvent.click(explorerButtons[0]);
      expect(screen.getByText('Cliquez sur une photo pour l\'agrandir en plein écran :')).toBeDefined();
      expect(screen.queryByText(/Album réservé aux membres du club/i)).toBeNull();
    });

    it('ignores a shared photo link of a locked album for a visitor', () => {
      render(<GalleryView initialAlbums={mixedAlbums} isAuthenticated={false} initialAlbumId="priv-1" initialPhoto={2} />);
      expect(screen.queryByRole('dialog', { name: /Visionneuse plein écran/i })).toBeNull();
      expect(screen.getByText(/Album réservé aux membres connectés/i)).toBeDefined();
    });
  });
});

describe('GalleryView call for photos', () => {
  it('sends members to the contact page, not to a mailbox that may not exist', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated />);
    const card = screen.getByRole('region', { name: /Transmettre des photographies/i });
    expect(within(card).getByRole('link', { name: /Transmettre des photos/i })).toHaveAttribute('href', '/contact');
  });
});

describe('GalleryView deep link', () => {
  it('opens the album named by initialAlbumId on load', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated initialAlbumId="alb-2" />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getAllByText('La Blanmontoise Printanière').length).toBeGreaterThan(1);
  });

  it('ignores an unknown initialAlbumId', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated initialAlbumId="nope" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the viewer on the photo named by initialPhoto (1-based)', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated initialAlbumId="alb-1" initialPhoto={2} />);
    expect(screen.getByRole('dialog', { name: /Visionneuse plein écran/i })).toBeDefined();
    expect(screen.getByText(/Photo 2 sur 3/i)).toBeDefined();
  });

  it('ignores a photo number outside the album', () => {
    render(<GalleryView initialAlbums={mockAlbums} isAuthenticated initialAlbumId="alb-1" initialPhoto={9} />);
    expect(screen.queryByRole('dialog', { name: /Visionneuse plein écran/i })).toBeNull();
    expect(screen.getByRole('dialog', { name: /Sortie Ardennaise/i })).toBeDefined();
  });
});
