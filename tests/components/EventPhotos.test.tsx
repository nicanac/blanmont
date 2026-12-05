/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, afterEach } from 'vitest';
import EventPhotos, { takenLabel } from '@/app/calendrier/EventPhotos';
import type { EventAlbum } from '@/app/lib/event-albums';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));
vi.mock('next/image', () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/app/components/reactbits/AnimatedContent', () => ({
  default: ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={className}>{children}</div>,
}));
vi.mock('@/app/components/reactbits/BounceCards', () => ({ default: () => <div data-testid="fan" /> }));

const album = (id: string, over: Partial<EventAlbum> = {}): EventAlbum => ({
  id,
  title: `Album ${id}`,
  coverUrl: 'https://lh3.googleusercontent.com/pw/c',
  photoCount: 8,
  isPublic: true,
  images: [],
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockClear();
});

describe('EventPhotos', () => {
  it('shows the linked albums to everyone, with a fan of the first album’s photos', () => {
    const images = ['a', 'b', 'c', 'd'].map((p) => `https://lh3.googleusercontent.com/pw/${p}`);
    render(<EventPhotos eventId="e1" isoDate="2026-05-23" albums={[album('a1', { images })]} isAdmin={false} eventDone />);
    expect(screen.getByRole('heading', { name: 'Photos de la sortie' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Album a1/ })).toHaveAttribute('href', '/galerie?album=a1');
    expect(screen.getByTestId('fan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Délier/ })).not.toBeInTheDocument();
  });

  it('prints nothing for a member when the ride has no album, and never the candidates', () => {
    const { container } = render(
      <EventPhotos eventId="e1" isoDate="2026-05-23" candidates={[album('c1')]} isAdmin={false} eventDone />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('offers an admin the albums of the day and links one in a click', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <EventPhotos
        eventId="e1"
        isoDate="2026-05-23"
        candidates={[album('c1', { takenFrom: '2026-05-23', takenTo: '2026-05-24' })]}
        isAdmin
        eventDone
      />
    );
    expect(screen.getByText(/Photos du 23 mai 2026 au 24 mai 2026/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Lier à cette sortie/ }));

    expect(fetchMock).toHaveBeenCalledWith('/api/admin/galerie/link', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ albumId: 'c1', eventId: 'e1' });
    await waitFor(() => expect(screen.getByRole('button', { name: /Délier « Album c1 »/ })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Lier à cette sortie/ })).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it('tells an admin there is no album of that day and links to adding one', () => {
    render(<EventPhotos eventId="e 1" isoDate="2026-05-23" isAdmin eventDone />);
    expect(screen.getByText(/Aucun album de la galerie/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ajouter l’album de la sortie/ })).toHaveAttribute(
      'href',
      '/admin/galerie?event=e%201'
    );
  });

  it('prints nothing for an upcoming ride without album, even to an admin', () => {
    const { container } = render(<EventPhotos eventId="e1" isoDate="2099-05-23" isAdmin eventDone={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('labels the photo days', () => {
    expect(takenLabel({ takenFrom: '2026-05-23', takenTo: '2026-05-23' })).toBe('Photos du 23 mai 2026');
    expect(takenLabel({})).toBe('');
  });
});
