import type { MissionCard } from './catalogue';
import { dueCards, type CourseProgress } from './progress';
import type { Question } from './steps';

/** Questions of one sitting: thirty seconds, never a chore. */
export const SITTING = 5;

export interface ReviewQuestion extends Question {
  mission: MissionCard;
}

/** The questions of a course, each with the mission that taught it. */
export const bankOf = (missions: readonly (MissionCard & { questions: readonly Question[] })[]): ReviewQuestion[] =>
  missions.flatMap((mission) => mission.questions.map((q) => ({ ...q, mission })));

/** What to ask today, the longest waiting first. A question that no longer exists is left out. */
export const dueQuestions = (all: readonly ReviewQuestion[], progress: CourseProgress, today: string): ReviewQuestion[] =>
  dueCards(progress, today)
    .flatMap((id) => all.filter((q) => q.id === id))
    .slice(0, SITTING);

/** Questions already met, the least known first, for a person who wants more. They do not move the calendar twice. */
export const knownQuestions = (all: readonly ReviewQuestion[], progress: CourseProgress): ReviewQuestion[] =>
  all.filter((q) => progress.cards[q.id])
    .sort((a, b) => progress.cards[a.id].box - progress.cards[b.id].box || progress.cards[a.id].due.localeCompare(progress.cards[b.id].due))
    .slice(0, SITTING);
