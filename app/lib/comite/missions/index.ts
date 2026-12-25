/** The lessons of « Le Brevet du comité », one file per petal, joined to their card of the catalogue. */
import { COMMITTEE_CATALOGUE } from '../catalogue';
import type { ClubMission, Lesson } from '../club';
import { MAISON } from './maison';
import { MEMBRES } from './membres';
import { PROLOGUE } from './prologue';
import { SORTIES } from './sorties';
import { TRESORERIE } from './tresorerie';
import { VITRINE } from './vitrine';

const LESSONS: Record<string, Lesson> = { ...PROLOGUE, ...SORTIES, ...MEMBRES, ...TRESORERIE, ...VITRINE, ...MAISON };

export const COMMITTEE_MISSIONS: readonly ClubMission[] = COMMITTEE_CATALOGUE.flatMap((card) => (LESSONS[card.id] ? [{ ...card, ...LESSONS[card.id] }] : []));
export const committeeMissionById = (id: string): ClubMission | undefined => COMMITTEE_MISSIONS.find((m) => m.id === id);
