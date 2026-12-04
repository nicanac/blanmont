/**
 * How a route sheet reads the day's wind in French: where it comes from, and whether
 * the riders get it in the face going out or coming home.
 */
import { getWindCardinal } from '@/app/lib/weather';
import { windCompatibility } from './catalogue';

/** French reading of the wind against the route: where it is in the riders' faces. */
export function windHint(
  routeBearing: number | null | undefined,
  windFromDeg: number | null | undefined
): string | null {
  switch (windCompatibility(routeBearing, windFromDeg)) {
    case 'favorable':
      return 'de face à l’aller, dans le dos au retour';
    case 'contraire':
      return 'dans le dos à l’aller, de face au retour';
    case 'lateral':
      return 'de côté sur l’essentiel du parcours';
    default:
      return null;
  }
}

/** "d’ouest", "de sud-ouest": where the wind comes from, as a French complement. */
export function windFrom(degrees: number): string {
  const name = getWindCardinal(degrees).name.toLocaleLowerCase('fr-BE');
  return /^[aeiou]/.test(name) ? `d’${name}` : `de ${name}`;
}
