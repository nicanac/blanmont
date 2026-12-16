/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { StreamedValue } from '@/app/components/carte/Streamed';

describe('StreamedValue (a part that streams in after the page)', () => {
  it('renders a value the server already has at once, without a fallback', () => {
    render(
      <StreamedValue value={3} fallback={<p>chargement</p>}>
        {(n) => <p>{n} avis</p>}
      </StreamedValue>
    );
    expect(screen.getByText('3 avis')).toBeInTheDocument();
    expect(screen.queryByText('chargement')).not.toBeInTheDocument();
  });

  it('holds its place with the fallback until the promise settles, then renders the value', async () => {
    let resolve!: (n: number) => void;
    const pending = new Promise<number>((r) => (resolve = r));
    await act(async () => {
      render(
        <div>
          <p>Carte</p>
          <StreamedValue value={pending} fallback={<p>chargement</p>}>
            {(n) => <p>{n} avis</p>}
          </StreamedValue>
        </div>
      );
    });
    // The rest of the component does not wait.
    expect(screen.getByText('Carte')).toBeInTheDocument();
    expect(screen.getByText('chargement')).toBeInTheDocument();

    await act(async () => resolve(5));
    expect(screen.getByText('5 avis')).toBeInTheDocument();
    expect(screen.queryByText('chargement')).not.toBeInTheDocument();
  });

  it('lets several parts read the same promise, each landing in its own place', async () => {
    const reading = Promise.resolve({ speed: 18 });
    await act(async () => {
      render(
        <div>
          <StreamedValue value={reading}>{(w) => <button type="button">Vent {w.speed}</button>}</StreamedValue>
          <StreamedValue value={reading}>{(w) => <p>Légende {w.speed} km/h</p>}</StreamedValue>
        </div>
      );
    });
    expect(screen.getByRole('button', { name: 'Vent 18' })).toBeInTheDocument();
    expect(screen.getByText('Légende 18 km/h')).toBeInTheDocument();
  });
});
