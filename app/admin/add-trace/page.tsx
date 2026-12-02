'use client';

import AddTraceFlow from '../../features/admin/components/AddTraceFlow';
import { Spinner } from '@/app/components/ui/Spinner';
import { useRequireAuth } from '@/app/hooks/useRequireAuth';
import AdminPageHeader from '../components/AdminPageHeader';

export default function AddTracePage(): React.ReactElement {
    // Waits for the session check before redirecting a visitor, so a signed-in member who reloads
    // the page is not bounced to the login page (#273 pattern).
    const { ready } = useRequireAuth('/admin/add-trace');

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
                description="Collez le lien du parcours : les champs se remplissent, vous ajustez avant d’enregistrer."
            />
            <AddTraceFlow />
        </div>
    );
}
