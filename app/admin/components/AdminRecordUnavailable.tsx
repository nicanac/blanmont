import React from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import EmptyState from '@/app/components/ui/EmptyState';

/** Why an edit page has no record to show: it is gone, or it could not be read. */
export type RecordLoadFailure = 'missing' | 'failed';

/**
 * Takes the place of an edit form whose record did not load. An empty form there would look like a
 * real record, and saving it would overwrite the stored one with blanks.
 */
export default function AdminRecordUnavailable({
  failure,
  missingTitle,
  backHref,
  backLabel,
}: {
  failure: RecordLoadFailure;
  /** « Ce membre n’existe plus » */
  missingTitle: string;
  backHref: string;
  backLabel: string;
}): React.ReactElement {
  const back = { label: backLabel, href: backHref };
  if (failure === 'missing') {
    return (
      <EmptyState
        icon={ExclamationTriangleIcon}
        headingLevel={1}
        title={missingTitle}
        description="La fiche a été supprimée, ou l’adresse de la page est incomplète."
        primaryAction={back}
      />
    );
  }
  return (
    <EmptyState
      icon={ExclamationTriangleIcon}
      headingLevel={1}
      title="La fiche n’a pas pu être chargée"
      description="Rien n’a été modifié. Vérifiez votre connexion, puis réessayez."
      primaryAction={{ label: 'Réessayer', onClick: () => window.location.reload() }}
      secondaryAction={back}
    />
  );
}
