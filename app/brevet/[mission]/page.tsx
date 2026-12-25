import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BrevetPractice from '@/app/components/brevet/BrevetPractice';
import type { PracticeKind } from '@/app/components/brevet/PracticeRun';
import { CATALOGUE, cardOf } from '@/app/lib/brevet/catalogue';

/**
 * A control of « Le Brevet », its exam (`epreuve`) or the free ride (`libre`): the club's real screens on invented
 * data, in the browser only (docs/brevet.md). Open to everybody: nothing real is read here.
 */

const TITLES: Record<string, string> = { epreuve: 'Le grand samedi', libre: 'Sortie libre' };
const kindOf = (id: string): PracticeKind | null =>
  id === 'epreuve' ? 'exam' : id === 'libre' ? 'free' : cardOf(id) ? 'mission' : null;

export const dynamicParams = false;
export function generateStaticParams(): { mission: string }[] {
  return [...CATALOGUE.map((m) => m.id), ...Object.keys(TITLES)].map((mission) => ({ mission }));
}

export async function generateMetadata({ params }: { params: Promise<{ mission: string }> }): Promise<Metadata> {
  const { mission } = await params;
  return {
    title: `${cardOf(mission)?.title ?? TITLES[mission] ?? 'Contrôle'} · Le Brevet`,
    robots: { index: false, follow: false },
  };
}

export default async function BrevetMissionPage({ params }: { params: Promise<{ mission: string }> }): Promise<React.ReactElement> {
  const { mission } = await params;
  const kind = kindOf(mission);
  if (!kind) notFound();
  return <BrevetPractice kind={kind} id={mission} />;
}
