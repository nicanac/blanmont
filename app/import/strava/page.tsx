import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/app/lib/auth/session';
import { isSessionAdmin } from '@/app/lib/auth/session-token';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { buttonVariants } from '@/app/components/ui/Button';
import { getStravaAuthLink } from './actions';
import ImportForm from './ImportForm'; // Client component

const BackToTraces = (
    <Link href="/traces" className={buttonVariants({ variant: 'outline' })}>
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        Retour aux parcours
    </Link>
);

export default async function StravaImportPage(): Promise<React.ReactElement> {
    // Importing writes to the catalogue, which only admins may do (the actions check it too):
    // visitors go to the login page, members back to the routes.
    const session = await getSessionUser();
    if (!session) redirect('/login?redirect=/import/strava');
    if (!isSessionAdmin(session)) redirect('/traces');

    const cookieStore = await cookies();
    const accessToken = cookieStore.get('strava_access_token');

    // If not connected
    if (!accessToken) {
        const authLink = await getStravaAuthLink();
        return (
            <SheetHeader
                sheet="Import Strava"
                title="Connexion à Strava"
                description="Pour importer vos sorties, associez votre compte Strava."
                actions={
                    <>
                        <a href={authLink} className={buttonVariants()}>
                            Se connecter avec Strava
                        </a>
                        {BackToTraces}
                    </>
                }
            />
        );
    }

    return (
        <>
            <SheetHeader
                sheet="Import Strava"
                title="Importer depuis Strava"
                description="Collez l’URL d’une activité pour créer un nouveau parcours."
                actions={BackToTraces}
            />
            <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
                <div className="overflow-hidden rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2">
                    <div className="p-6">
                        <ImportForm />
                    </div>
                </div>
            </div>
        </>
    );
}
