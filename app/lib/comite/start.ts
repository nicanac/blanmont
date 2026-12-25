/** Where each course of « Le Brevet du comité » begins, who may ride it, and what happens in it. Used by the server. */
import type { Scene } from '@/app/lib/brevet/steps';
import type { Club } from './club';
import { committeeMissionById } from './missions';
import { COMMITTEE_OBJECTIVES } from './missions/epreuve';

export interface CommitteeStart {
  course: string;
  path: string;
  /** Page the officer must be able to open; the dashboard for the exam and the free ride. */
  opens: string;
  stage?: (club: Club) => Club;
}

export function committeeStart(course: string): CommitteeStart | null {
  if (course === 'libre' || course === 'epreuve') return { course, path: '/admin', opens: '/admin' };
  const mission = committeeMissionById(course);
  return mission ? { course, path: mission.start, opens: mission.opens, stage: mission.stage } : null;
}

/** What another person does during a step: the server plays it, on its own club. */
export function sceneOf(course: string, step: string): Scene<Club> | undefined {
  const steps = course === 'epreuve' ? COMMITTEE_OBJECTIVES : (committeeMissionById(course)?.steps ?? []);
  return steps.find((s) => s.id === step)?.scene;
}
