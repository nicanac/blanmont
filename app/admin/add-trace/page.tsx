'use client';

import AddTraceForm from '../../features/admin/components/AddTraceForm';
import { Spinner } from '@/app/components/ui/Spinner';
import { useRequireAuth } from '@/app/hooks/useRequireAuth';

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
        <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl mx-auto">
                <div className="text-center mb-10">
                    <h1 className="text-3xl font-bold text-gray-900">Ajouter un Parcours</h1>
                    <p className="mt-2 text-gray-600">
                        Ajoutez manuellement un parcours au catalogue du club.
                        Connecté en tant que <span className="font-semibold">{user?.name}</span>.
                    </p>
                </div>
                <AddTraceForm />
            </div>
        </div>
    );
}
