import React from 'react';
import { ROUTE } from '@/app/lib/brevet/course';
import type { CourseProgress } from '@/app/lib/brevet/progress';
import { PETALS, placeOf, type CommitteeCard } from '@/app/lib/comite/catalogue';
import { cn } from '@/app/utils/cn';
import { pluralize } from '@/app/utils/format';
import { diplomaLine, DiplomaSheet } from '../Diploma';
import { Stamp } from '../Stamp';
import { PETAL_STROKE } from './CloverMap';
import { markOf } from './marks';

/** The petals ridden from end to end, for this officer. */
export const petalsDone = (cards: readonly CommitteeCard[], stamps: CourseProgress['stamps']): string[] =>
  PETALS.filter((p) => p.id !== 'prologue' && cards.some((m) => m.petal === p.id) && cards.every((m) => m.petal !== p.id || stamps[m.id])).map((p) => p.title);

const list = (names: string[]): string => names.map((n) => n.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' et $1');

/** The diploma of the committee: the clover in its five inks, and the stamps of the officer's own pages. */
export function CommitteeDiploma({ name, cards, progress, className }: { name: string; cards: readonly CommitteeCard[]; progress: CourseProgress; className?: string }): React.ReactElement {
  const { exam, stamps } = progress;
  const petals = petalsDone(cards, stamps);
  const columns = cards.length < 12 ? 'grid-cols-3' : cards.length < 16 ? 'grid-cols-4' : '-mx-[2cqw] w-[40cqw] shrink-0 grid-cols-5';
  return (
    <DiplomaSheet
      name={name}
      className={className}
      title={
        <span className="block text-[6cqw] leading-[0.92]">
          Brevet
          <br />
          du comité
        </span>
      }
      facts={petals.length > 0 ? `Tamponné : ${list(petals)}` : `${pluralize(cards.length, 'page')} de l’administration à prendre en main`}
      says={`qui tient la semaine du club, répond à qui écrit, retrouve chaque euro et laisse la maison en ordre au suivant, et l’a prouvé à la semaine du comité${exam ? ` avec ${exam.score} % des objectifs atteints` : ''}.`}
      passedAt={exam?.passedAt}
      sheetClassName="w-[140cqw] left-[calc(66%-75.6cqw)] top-[calc(50%-79.8cqw)]"
      roads={PETALS.map((p) => (
        <g key={p.id}>
          <path d={p.route.coursePath()} className={cn(diplomaLine, 'stroke-white')} strokeWidth={7} />
          {/* Printed on white, by day as by night. */}
          <path d={p.route.coursePath()} className={cn(diplomaLine, PETAL_STROKE[p.id].replace(/ dark:\S+/, ''))} strokeWidth={3} />
        </g>
      ))}
      columns={columns}
      stamps={[
        ...cards.map((m) => {
          const stamp = stamps[m.id];
          return { id: m.id, stamp: stamp ? <Stamp control={m.control} post={placeOf(m)} mark={markOf(m)} level={stamp.level} date={stamp.doneAt} onPaper className="size-full" /> : null };
        }),
        { id: 'arrivee', label: 'Arrivée', stamp: exam ? <Stamp control={0} post={ROUTE.controls[0]} level={exam.score === 100 ? 3 : 2} date={exam.passedAt} onPaper className="size-full" /> : null },
      ]}
    />
  );
}
