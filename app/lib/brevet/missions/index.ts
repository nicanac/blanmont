import type { Mission } from '../steps';
import { apresSortie } from './apres-sortie';
import { calendrier } from './calendrier';
import { carreVert } from './carre-vert';
import { equipement } from './equipement';
import { messages } from './messages';
import { parcours } from './parcours';
import { pass } from './pass';
import { profil } from './profil';
import { seReperer } from './se-reperer';
import { signes } from './signes';
import { sondage } from './sondage';

/** The lessons, in the order of the road. Loaded only by the practice and review pages. */
export const MISSIONS: Mission[] = [
  seReperer,
  profil,
  pass,
  sondage,
  calendrier,
  parcours,
  signes,
  apresSortie,
  carreVert,
  messages,
  equipement,
];

export const missionById = (id: string): Mission | undefined => MISSIONS.find((m) => m.id === id);
