/**
 * The film's inks, as numbers for the graphics card. Every value is a token of `app/globals.css`
 * (a test keeps them equal): the shaders print the night sheet and the day sheet in one frame, so
 * they cannot read the CSS variables of the theme on screen.
 */
export const FILM_INKS = {
  night: {
    ground: ['--color-night', '#0d1013'],
    letter: ['--color-snow', '#eef1f4'],
    contour: ['--map-contour', '#4a3a2b'],
    contourIndex: ['--map-contour-index', '#74553a'],
    woods: ['--map-woods', '#16231a'],
    water: ['--map-water', '#3f86cf'],
    road: ['--map-road-tertiary', '#3b3f45'],
  },
  day: {
    ground: ['--color-paper', '#fbfbf8'],
    letter: ['--color-ink', '#16181b'],
    contour: ['--map-contour', '#dfb68e'],
    contourIndex: ['--map-contour-index', '#b77a44'],
    woods: ['--map-woods', '#dcebcf'],
    water: ['--map-water', '#2b78c2'],
    road: ['--map-road-tertiary', '#c9c3b6'],
  },
  red: ['--color-brand-vif', '#e03e3e'],
  green: ['--color-vert-vif', '#3fa35e'],
} as const;

/** "#rrggbb" → [r, g, b], 0–1. */
export function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
