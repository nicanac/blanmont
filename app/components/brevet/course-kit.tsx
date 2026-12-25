'use client';

import React, { createContext, useContext } from 'react';
import { CATALOGUE, type MissionCard } from '@/app/lib/brevet/catalogue';
import { ROUTE, type Route } from '@/app/lib/brevet/course';
import { BREVET_CERTIFICATE, BREVET_EXAM, BREVET_HOME, missionHref } from '@/app/lib/brevet/paths';
import { landmarkOf } from './landmarks';

/** What the shared screens (coach, stages, quiz, exam, stamps) need to know about the course they belong to. */
export interface CourseKit {
  /** The missions this person rides, in order. */
  cards: readonly MissionCard[];
  home: string;
  /** First screen of the practice. */
  start: string;
  exam: string;
  certificate: string;
  hrefOf: (id: string) => string;
  /** The road a mission is on: its control is `route.controls[card.control]`. */
  routeOf: (card: Pick<MissionCard, 'id'>) => Route;
  /** What is carved on the stamp, in a 24 × 24 frame. */
  markOf: (card: Pick<MissionCard, 'id' | 'control'>) => React.ReactNode;
  coachName: string;
  examName: string;
  examStart: string;
  /** Widest window where the site shows its phone menu. */
  phoneUpTo: number;
  /** Closes the practice before leaving it, when it lives on the server. */
  leave?: (href: string) => void;
}

export const MEMBERS_KIT: CourseKit = {
  cards: CATALOGUE,
  home: BREVET_HOME,
  start: '/',
  exam: BREVET_EXAM,
  certificate: BREVET_CERTIFICATE,
  hrefOf: missionHref,
  routeOf: () => ROUTE,
  markOf: ({ control }) => landmarkOf(control),
  coachName: 'Votre capitaine de route',
  examName: 'Le grand samedi',
  examStart: 'Rouler le grand samedi',
  phoneUpTo: 1279,
};

const KitContext = createContext<CourseKit>(MEMBERS_KIT);
export const CourseKitProvider = KitContext.Provider;
export const useCourseKit = (): CourseKit => useContext(KitContext);

/** A link that leaves the practice: it loads the page anew, because the practice stands in for the club until then. */
export function LeaveLink({ children, href = '', ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>): React.ReactElement {
  const { leave } = useCourseKit();
  return (
    <a
      data-brevet-out
      href={href}
      onClick={
        leave &&
        ((event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          leave(href);
        })
      }
      {...rest}
    >
      {children}
    </a>
  );
}
