/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import RideWeatherBadge from '@/app/components/ui/RideWeatherBadge';
import * as weatherLib from '@/app/lib/weather';

describe('RideWeatherBadge component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading state initially', () => {
    vi.spyOn(weatherLib, 'getRideWeather').mockImplementation(() => new Promise(() => {}));

    render(<RideWeatherBadge isoDate="2026-05-16" departure="8h30" />);
    expect(screen.getByText('Météo…')).toBeInTheDocument();
  });

  it('says the forecast is unavailable when it could not be read', async () => {
    vi.spyOn(weatherLib, 'getRideWeather').mockResolvedValue(null);
    render(<RideWeatherBadge isoDate="2026-05-16" departure="8h30" />);
    expect(await screen.findByText('Météo indisponible')).toBeInTheDocument();
  });

  it('renders fallback badge when weather is not yet available (> J-14)', async () => {
    vi.spyOn(weatherLib, 'getRideWeather').mockResolvedValue({
      date: '2026-05-16',
      weatherCode: 0,
      isAvailable: false,
      temperature: 0,
      condition: '',
      icon: '',
      windSpeed: 0,
      windDirection: 0,
      windCardinal: 'N',
      windDescription: '',
      precipitationProb: 0,
    });

    render(<RideWeatherBadge isoDate="2026-09-30" />);

    await waitFor(() => {
      expect(screen.getByText(/météo disponible j-14/i)).toBeInTheDocument();
    });
  });

  it('renders weather forecast details when data is available', async () => {
    vi.spyOn(weatherLib, 'getRideWeather').mockResolvedValue({
      date: '2026-05-16',
      weatherCode: 0,
      isAvailable: true,
      temperature: 19,
      condition: 'Éclaircies agréables',
      icon: '⛅',
      windSpeed: 14,
      windDirection: 210,
      windCardinal: 'SO',
      windDescription: 'Vent modéré',
      precipitationProb: 25,
    });

    render(<RideWeatherBadge isoDate="2026-05-16" departure="8h30" />);

    await waitFor(() => {
      expect(screen.getByText(/éclaircies agréables/i)).toBeInTheDocument();
      expect(screen.getByText('19°C')).toBeInTheDocument();
      expect(screen.getByText(/14 km\/h/i)).toBeInTheDocument();
      expect(screen.getByText(/25% pluie/i)).toBeInTheDocument();
      expect(screen.getByText(/vent faible/i)).toBeInTheDocument();
    });
  });

  it('renders compact mode when compact prop is true', async () => {
    vi.spyOn(weatherLib, 'getRideWeather').mockResolvedValue({
      date: '2026-05-16',
      weatherCode: 0,
      isAvailable: true,
      temperature: 22,
      condition: 'Ensoleillé',
      icon: '☀️',
      windSpeed: 18,
      windDirection: 90,
      windCardinal: 'E',
      windDescription: 'Brise légère',
      precipitationProb: 0,
    });

    render(<RideWeatherBadge isoDate="2026-05-16" compact={true} />);

    await waitFor(() => {
      expect(screen.getByText('22°C')).toBeInTheDocument();
      // Speed, then unit and direction: two spans, so the phone stack can wrap between them.
      expect(screen.getByTitle(/ensoleillé/i)).toHaveTextContent(/18\s+km\/h E/);
    });
  });

  it('stacks the compact reading below sm when stackOnPhone is set, and passes className', async () => {
    vi.spyOn(weatherLib, 'getRideWeather').mockResolvedValue({
      date: '2026-05-16',
      weatherCode: 0,
      isAvailable: true,
      temperature: 6,
      condition: 'Éclaircies',
      icon: '⛅',
      windSpeed: 2,
      windDirection: 0,
      windCardinal: 'N',
      windDescription: 'Vent de Nord',
      precipitationProb: 0,
    });

    render(
      <RideWeatherBadge isoDate="2026-05-16" compact stackOnPhone className="[grid-area:wx]" />
    );

    const badge = await screen.findByTitle(/éclaircies/i);
    expect(badge).toHaveClass('max-sm:flex-col', '[grid-area:wx]');
    expect(badge).toHaveTextContent(/2\s+km\/h N/);
    expect(screen.getByText(/km\/h/)).toHaveClass('max-sm:basis-full');
    // The arrow gives the direction in the narrow stack: the letter stays for screen readers only.
    expect(screen.getByText('N')).toHaveClass('max-sm:sr-only');
  });

  it('keeps the inline compact layout on every width without stackOnPhone', async () => {
    vi.spyOn(weatherLib, 'getRideWeather').mockResolvedValue({
      date: '2026-05-16',
      weatherCode: 0,
      isAvailable: true,
      temperature: 6,
      condition: 'Éclaircies',
      icon: '⛅',
      windSpeed: 2,
      windDirection: 0,
      windCardinal: 'N',
      windDescription: 'Vent de Nord',
      precipitationProb: 0,
    });

    render(<RideWeatherBadge isoDate="2026-05-16" compact />);

    const badge = await screen.findByTitle(/éclaircies/i);
    expect(badge.className).not.toMatch(/max-sm:/);
  });
});
