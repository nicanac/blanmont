/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TraceCard from '@/app/features/traces/components/TraceCard';
import TraceScatter from '@/app/features/traces/components/TraceScatter';
import RatingDistribution from '@/app/features/traces/components/RatingDistribution';
import ElevationProfile from '@/app/features/traces/components/ElevationProfile';
import { SeasonSparkline, seasonSeries } from '@/app/leaderboard/SeasonSparkline';
import { buildEntries } from '@/app/features/traces/lib/catalogue';
import { windFrom, windHint } from '@/app/features/traces/lib/wind-reading';
import type { Trace } from '@/app/types';

vi.mock('next/image', () => ({
  default: ({ src, alt, fill: _f, unoptimized: _u, priority: _p, ...props }: any) => <img src={src} alt={alt} {...props} />,
}));

function trace(over: Partial<Trace>): Trace {
  return { id: 'x', name: 'Boucle', distance: 100, elevation: 900, surface: 'Road', quality: 3, description: '', ...over };
}

const climb: [number, number][] = Array.from({ length: 41 }, (_, i) => {
  const km = i / 4;
  return [km, km <= 5 ? 120 : 120 + (km - 5) * 70];
});

describe('/traces: elevation sparkline on the card', () => {
  it('draws the route profile and reads its range out', () => {
    render(<TraceCard trace={{ ...trace({ id: 's1' }), hasGpx: false, elevationSpark: [120, 140, 180, 160] }} />);
    expect(screen.getByText('Profil altimétrique de 120 à 180 m')).toBeInTheDocument();
  });

  it('draws nothing when the route has no profile', () => {
    render(<TraceCard trace={trace({ id: 's2' })} />);
    expect(screen.queryByText(/Profil altimétrique/)).not.toBeInTheDocument();
  });
});

describe('/traces: distance × D+ scatter', () => {
  const entries = buildEntries([
    trace({ id: 'a', name: 'Courte', distance: 60, elevation: 400, lastDone: new Date().toISOString().slice(0, 10) }),
    trace({ id: 'b', name: 'Longue', distance: 160, elevation: 1900 }),
    trace({ id: 'c', name: 'Sans D+', distance: 80, elevation: 0 }),
  ]);

  it('places each measured route as a link to its sheet, along the distance axis', () => {
    render(<TraceScatter entries={entries} />);
    const list = screen.getByRole('list', { name: 'Parcours placés sur le nuage' });
    const links = within(list).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/traces/a', '/traces/b']);
    expect(links[0]).toHaveAccessibleName('Courte : 60 km, 400 m D+');
    expect(screen.getByText('1 parcours sans distance ou dénivelé ne figure pas')).toBeInTheDocument();
  });

  it('keys the colours by last ride and reads a point out on focus', () => {
    render(<TraceScatter entries={entries} />);
    expect(screen.getByText('Roulé ces 3 mois')).toBeInTheDocument();
    expect(screen.getByText('Date inconnue')).toBeInTheDocument();
    fireEvent.focus(screen.getByRole('link', { name: /Longue/ }));
    expect(screen.getByRole('heading', { name: 'Longue' })).toBeInTheDocument();
    expect(screen.getByText(/11,9 m\/km · dernière sortie inconnue/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ouvrir la fiche/ })).toHaveAttribute('href', '/traces/b');
  });
});

describe('/traces/[id]', () => {
  it('colours the profile by grade and keys the bands it uses', () => {
    const { container } = render(<ElevationProfile points={climb} totalDistanceKm={10} />);
    const bands = [...container.querySelectorAll('path[data-grade]')].map((p) => p.getAttribute('data-grade'));
    expect(bands[0]).toBe('plat');
    expect(bands).toContain('raide');
    expect(screen.getByText('Pente sur 400 m')).toBeInTheDocument();
    expect(screen.getByText('Raide')).toBeInTheDocument();
    expect(screen.queryByText('Descente')).not.toBeInTheDocument();
  });

  it('shows the rating distribution once there are two reviews', () => {
    const { rerender } = render(<RatingDistribution ratings={[5]} />);
    expect(screen.queryByRole('list', { name: 'Répartition des notes' })).not.toBeInTheDocument();
    rerender(<RatingDistribution ratings={[5, 5, 3]} />);
    const rows = within(screen.getByRole('list', { name: 'Répartition des notes' })).getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('2 avis à 5 étoiles');
    expect(rows[2]).toHaveTextContent('1 avis à 3 étoiles');
  });

  it('reads the wind against the route in French', () => {
    // Route heads west, wind from the west: headwind out, tailwind home.
    expect(windHint(270, 260)).toBe('de face à l’aller, dans le dos au retour');
    expect(windHint(90, 260)).toBe('dans le dos à l’aller, de face au retour');
    expect(windHint(0, 260)).toBe('de côté sur l’essentiel du parcours');
    expect(windHint(null, 260)).toBeNull();
    expect(windFrom(270)).toBe('d’ouest');
    expect(windFrom(225)).toBe('de sud-ouest');
  });
});

describe('/leaderboard: Panthéon season sparkline', () => {
  it('orders seasons oldest first and fills missing ones with zero', () => {
    expect(seasonSeries({ 2026: { carres: 9 }, 2024: { carres: 12 } }, [2026, 2025, 2024])).toEqual([
      { year: 2024, carres: 12 },
      { year: 2025, carres: 0 },
      { year: 2026, carres: 9 },
    ]);
  });

  it('labels each season for screen readers and needs two seasons', () => {
    const { rerender } = render(
      <SeasonSparkline series={[{ year: 2025, carres: 4 }, { year: 2026, carres: 10 }]} max={12} />
    );
    expect(screen.getByRole('img', { name: 'Carrés Verts par saison : 2025 : 4, 2026 : 10' })).toBeInTheDocument();
    rerender(<SeasonSparkline series={[{ year: 2026, carres: 10 }]} max={12} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
