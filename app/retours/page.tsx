import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { buttonVariants } from '@/app/components/ui/Button';
import { getSessionUser } from '@/app/lib/auth/session';
import { isFeedbackReviewer } from '@/app/lib/feedback/access';
import ReportsBoard from '@/app/components/feedback/reports/ReportsBoard';

export const metadata: Metadata = { title: 'Retours des utilisateurs', robots: { index: false } };
export const dynamic = 'force-dynamic';

/** Same board as /admin/retours, for club officers who cannot enter the admin area. */
export default async function RetoursPage(): Promise<React.ReactElement> {
  const session = await getSessionUser();
  if (!session) redirect('/login?redirect=/retours');

  if (!isFeedbackReviewer(session)) {
    return (
      <SheetHeader
        sheet="Retours"
        title="Accès réservé"
        description="Les retours sont visibles par les responsables du club et les administrateurs. Pour envoyer une remarque, utilisez le bouton « Donner un avis » du site."
        actions={
          <Link href="/" className={buttonVariants({ variant: 'outline' })}>
            Retour à l’accueil
          </Link>
        }
      />
    );
  }

  return (
    <>
      <SheetHeader
        sheet="Retours"
        title="Retours des utilisateurs"
        description="Captures et remarques envoyées depuis le site. Ouvrez un retour, répondez, puis marquez-le résolu ou écartez-le."
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <ReportsBoard />
      </div>
    </>
  );
}
