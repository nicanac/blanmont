import React from 'react';
import type { Metadata } from 'next';
import { getCalendarEvents } from '@/app/lib/firebase/calendar';
import { getBrusselsTodayIso } from '@/app/utils/date';
import YearPlanner from './YearPlanner';
import { plannerYear } from './planner-year';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Planning annuel · Admin',
};

interface PlanningPageProps {
  searchParams: Promise<{ annee?: string | string[] }>;
}

/**
 * /admin/events/planning: the year planner of the calendar manager. Covered by the `events`
 * section (pages under /admin/events), like the ride forms it writes through.
 */
export default async function PlanningPage({ searchParams }: PlanningPageProps): Promise<React.ReactElement> {
  const { annee } = await searchParams;
  const today = getBrusselsTodayIso();
  const year = plannerYear(annee, today);
  const events = (await getCalendarEvents()).filter((e) => e.isoDate?.startsWith(`${year}-`));

  // `key`: a new year starts a fresh planner (focus, open day and local rides).
  return <YearPlanner key={year} year={year} initialEvents={events} todayIso={today} />;
}
