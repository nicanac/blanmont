import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMyAdminAccessAction } from '@/app/admin/acces/actions';
import { Departure } from '@/app/components/brevet/comite/Departure';
import { committeeCardOf } from '@/app/lib/comite/cards';

const OTHERS: Record<string, string> = { epreuve: 'La semaine du comité', libre: 'Le bac à sable' };

export async function generateMetadata({ params }: { params: Promise<{ course: string }> }): Promise<Metadata> {
  const { course } = await params;
  return { title: `${committeeCardOf(course)?.title ?? OTHERS[course] ?? 'Étape'} · Brevet du comité` };
}

/** Where a stage begins: what it teaches, then the real screens on an invented club (docs/brevet.md). */
export default async function DeparturePage({ params }: { params: Promise<{ course: string }> }): Promise<React.ReactElement> {
  const { course } = await params;
  if (!committeeCardOf(course) && !Object.hasOwn(OTHERS, course)) notFound();
  return (
    <div className="flex justify-center lg:pt-4">
      <Departure course={course} access={await getMyAdminAccessAction()} />
    </div>
  );
}
