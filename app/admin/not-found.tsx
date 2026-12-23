import type { Metadata } from 'next';
import { MapIcon } from '@heroicons/react/24/outline';
import AdminEmptyState from './components/AdminEmptyState';

export const metadata: Metadata = { title: 'Page introuvable · Admin' };

/** A record or an address that does not exist, shown inside the back office: the menu stays there. */
export default function AdminNotFound(): React.ReactElement {
  return (
    <AdminEmptyState
      icon={MapIcon}
      headingLevel={1}
      title="Page introuvable"
      description="Cette fiche a été supprimée, ou l’adresse de la page est incomplète."
      primaryAction={{ label: 'Retour au tableau de bord', href: '/admin' }}
    />
  );
}
