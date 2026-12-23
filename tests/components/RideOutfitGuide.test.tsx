/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import RideOutfitGuide from '@/app/components/outfit/RideOutfitGuide';
import * as weatherLib from '@/app/lib/weather';
import type { RideConditions } from '@/app/lib/ride-outfit';

const cold: RideConditions = {
  tempStart: 4,
  tempMax: 7,
  tempMin: 4,
  feelsMin: 3,
  feelsMax: 5,
  windSpeed: 18,
  windGusts: 30,
  precipitationProb: 70,
  precipitationMm: 2,
  weatherCode: 61,
  uvMax: 1,
  dark: false,
  hours: 3,
};

describe('RideOutfitGuide', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    // CountUp (motion's useInView) observes the figure; jsdom has no IntersectionObserver.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      }
    );
  });

  it('renders nothing while the forecast is unknown', async () => {
    vi.spyOn(weatherLib, 'getRideConditions').mockResolvedValue(null);
    const { container } = render(<RideOutfitGuide isoDate="2027-03-01" departure="9h00" />);
    await waitFor(() => expect(weatherLib.getRideConditions).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('folds into one line with the band and felt temperature', async () => {
    vi.spyOn(weatherLib, 'getRideConditions').mockResolvedValue(cold);
    render(<RideOutfitGuide isoDate="2026-12-12" departure="8h30" hours={4} />);
    const summary = await screen.findByText('Tenue conseillée');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    // 3 − 2 = 1 °C: glacial.
    expect(screen.getByText('Glacial · ressenti 1 °C')).toBeInTheDocument();
    expect(weatherLib.getRideConditions).toHaveBeenCalledWith('2026-12-12', '8h30', 4);
  });

  it('lists what to wear and stamps the checklist once everything is ticked', () => {
    render(<RideOutfitGuide conditions={cold} departure="8h30" />);
    const details = screen.getByText('Tenue conseillée').closest('details') as HTMLDetailsElement;
    details.open = true;
    fireEvent(details, new Event('toggle'));

    expect(screen.getByRole('img', { name: /tenue glacial/i })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Veste imperméable/ })).toBeInTheDocument();
    expect(screen.getByText('Pluie 70 %')).toBeInTheDocument();

    const boxes = within(details).getAllByRole('checkbox');
    boxes.forEach((box) => fireEvent.click(box));
    expect(screen.getByText('Prêt à rouler')).toBeInTheDocument();
  });

  it('remembers the comfort setting and dresses accordingly', () => {
    render(<RideOutfitGuide conditions={{ ...cold, feelsMin: 17, feelsMax: 17, precipitationProb: 0, precipitationMm: 0, weatherCode: 3 }} />);
    expect(screen.getByText('Tempéré · ressenti 15 °C')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("J'ai chaud"));
    expect(window.localStorage.getItem('blanmont:tenue-confort')).toBe('chaud');
    expect(screen.getByText('Doux · ressenti 18 °C')).toBeInTheDocument();
  });
});
