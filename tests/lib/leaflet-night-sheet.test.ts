import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The raster basemaps are printed for daylight; on the night sheet app/globals.css dims the
 * tile pane alone and re-grounds the controls Leaflet ships in white (audit item 23).
 */
const css = fs.readFileSync(path.resolve(__dirname, '..', '..', 'app', 'globals.css'), 'utf8');

/** The declarations of every rule whose selector list contains `selector`, joined. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[,}\\s])${escaped}\\s*(?:,[^{]*)?\\{([^}]*)\\}`, 'gm');
  return Array.from(css.matchAll(re), (m) => m[1]).join('\n');
}

describe('Leaflet on the night sheet', () => {
  it('inverts and dims the tile pane only, so routes and markers keep their inks', () => {
    const tiles = rule('.dark .leaflet-tile-pane');
    expect(tiles).toMatch(/filter:\s*invert\(1\)\s+hue-rotate\(180deg\)/);
    expect(css).not.toMatch(/\.dark \.leaflet-container\s*\{[^}]*filter:/);
    expect(css).not.toMatch(/\.dark \.leaflet-(overlay|marker|tooltip)-pane\s*\{[^}]*filter:/);
  });

  it('grounds the container on the map paper while tiles load', () => {
    expect(rule('.dark .leaflet-container')).toContain('var(--map-paper)');
  });

  it('puts the attribution above Leaflet’s own rule (it loads after globals.css)', () => {
    expect(css).toContain('.dark .leaflet-container .leaflet-control-attribution');
  });

  it('dresses the zoom controls and tooltips with night grounds, never white', () => {
    expect(rule('.dark .leaflet-bar a')).toContain('var(--color-night-2)');
    expect(rule('.dark .leaflet-tooltip')).toContain('var(--color-night-2)');
  });
});
