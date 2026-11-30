'use client';

import AddTraceForm from '../../features/admin/components/AddTraceForm';
import { Spinner } from '@/app/components/ui/Spinner';
import { useRequireAuth } from '@/app/hooks/useRequireAuth';
import AdminPageHeader from '../components/AdminPageHeader';

export default function AddTracePage() {
    // Waits for the session check before redirecting a visitor, so a signed-in member who reloads
    // the page is not bounced to the login page (#273 pattern).
    const { user, ready } = useRequireAuth('/admin/add-trace');

    if (!ready) {
        return (
            <div className="min-h-screen flex items-center justify-center p-8">
                <Spinner size="lg" label="Vérification de votre session..." />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <AdminPageHeader
                variant="compact"
                backHref="/admin/traces"
                backLabel="Retour aux traces et parcours"
                title="Ajouter un parcours"
                description={
                    <>
                        Ajoutez manuellement un parcours au catalogue du club. Connecté en tant que{' '}
                        <span className="font-semibold">{user?.name}</span>.
                    </>
                }
            />
            <AddTraceForm />
        </div>
    );
}
