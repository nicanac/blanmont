'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { foldSearchText } from '@/app/lib/search-fold';
import {
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  EnvelopeIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import AdminSection from '@/app/admin/components/AdminSection';
import FilterChips from '@/app/admin/components/FilterChips';
import {
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTdClass,
  adminTextLinkClass,
  adminThClass,
  adminTheadClass,
} from '@/app/admin/components/admin-ui';
import {
  CONTACT_TOPICS,
  contactStatusMeta,
  contactTopicLabel,
} from '@/app/constants/contact';
import type {
  ContactRequest,
  ContactRequestStatus,
  ContactRequestTopic,
} from '@/app/types';
import {
  deleteContactRequestAction,
  updateContactNotesAction,
  updateContactStatusAction,
} from '../actions';
import ContactDetailDialog from './ContactDetailDialog';
import { Select } from '@/app/components/ui/Select';
import { csvCell } from '@/app/lib/csv';
import { getBrusselsTodayIso } from '@/app/utils/date';

interface ContactsManagerProps {
  initialContacts: ContactRequest[];
}

type StatusFilter = 'all' | ContactRequestStatus;

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-BE', {
      timeZone: 'Europe/Brussels',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function ContactsManager({
  initialContacts,
}: ContactsManagerProps): React.ReactElement {
  const [contacts, setContacts] = useState<ContactRequest[]>(initialContacts);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [topicFilter, setTopicFilter] = useState<'all' | ContactRequestTopic>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedId) ?? null,
    [contacts, selectedId]
  );

  const counts = useMemo(() => {
    let newCount = 0;
    let readCount = 0;
    let repliedCount = 0;
    let archivedCount = 0;
    for (const c of contacts) {
      if (c.status === 'new') newCount += 1;
      else if (c.status === 'read') readCount += 1;
      else if (c.status === 'replied') repliedCount += 1;
      else if (c.status === 'archived') archivedCount += 1;
    }
    return {
      all: contacts.length,
      new: newCount,
      read: readCount,
      replied: repliedCount,
      archived: archivedCount,
    };
  }, [contacts]);

  const filtered = useMemo(() => {
    // Accent-insensitive: "sebastien" finds "Sébastien".
    const q = foldSearchText(query).trim();
    return contacts.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (topicFilter !== 'all' && item.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        foldSearchText(item.fullName).includes(q) ||
        foldSearchText(item.email).includes(q) ||
        foldSearchText(item.subject).includes(q) ||
        foldSearchText(item.message).includes(q)
      );
    });
  }, [contacts, statusFilter, topicFilter, query]);

  const handleStatusChange = async (
    id: string,
    status: ContactRequestStatus
  ): Promise<boolean> => {
    const previous = contacts;
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status } : c))
    );

    const res = await updateContactStatusAction(id, status);
    if (!res.success) {
      setContacts(previous);
      toast.error(res.error || 'Impossible de mettre à jour le statut.');
      return false;
    }

    if (res.repliedAt || res.repliedBy) {
      setContacts((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                status,
                repliedAt: res.repliedAt ?? c.repliedAt,
                repliedBy: res.repliedBy ?? c.repliedBy,
              }
            : c
        )
      );
    }
    toast.success(`Statut mis à jour : ${contactStatusMeta(status).label}`);
    return true;
  };

  const handleOpenContact = async (contact: ContactRequest): Promise<void> => {
    setSelectedId(contact.id);
    if (contact.status === 'new') {
      setContacts((prev) =>
        prev.map((c) => (c.id === contact.id ? { ...c, status: 'read' } : c))
      );
      const res = await updateContactStatusAction(contact.id, 'read');
      if (!res.success) {
        setContacts((prev) =>
          prev.map((c) => (c.id === contact.id ? { ...c, status: 'new' } : c))
        );
      }
    }
  };

  const handleSaveNotes = async (id: string, adminNotes: string): Promise<boolean> => {
    const res = await updateContactNotesAction(id, { adminNotes });
    if (!res.success) {
      toast.error(res.error || 'Échec de la sauvegarde des notes.');
      return false;
    }
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, adminNotes } : c))
    );
    toast.success('Notes internes enregistrées.');
    return true;
  };

  const handleDelete = async (id: string): Promise<boolean> => {
    const res = await deleteContactRequestAction(id);
    if (!res.success) {
      toast.error(res.error || 'Échec de la suppression.');
      return false;
    }
    setContacts((prev) => prev.filter((c) => c.id !== id));
    setSelectedId(null);
    toast.success('Message supprimé.');
    return true;
  };

  const handleExportCsv = (): void => {
    if (filtered.length === 0) return;

    const headers = [
      'ID',
      'Date',
      'Nom complet',
      'Email',
      'Téléphone',
      'Sujet',
      'Objet',
      'Message',
      'Statut',
      'Notes internes',
    ];

    const rows = filtered.map((item) =>
      [
        csvCell(item.id),
        csvCell(item.createdAt ? formatDate(item.createdAt) : ''),
        csvCell(item.fullName),
        csvCell(item.email),
        csvCell(item.phone ?? ''),
        csvCell(contactTopicLabel(item.topic)),
        csvCell(item.subject),
        csvCell(item.message),
        csvCell(contactStatusMeta(item.status).label),
        csvCell(item.adminNotes ?? ''),
      ].join(';')
    );

    const csv = '\uFEFF' + [headers.map(csvCell).join(';'), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `messages_contact_blanmont_${getBrusselsTodayIso()}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const resetFilters = (): void => {
    setStatusFilter('all');
    setTopicFilter('all');
    setQuery('');
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        sheet="Messagerie Club"
        title="Messages de Contact"
        icon={EnvelopeIcon}
        legend={[
          { term: 'Nouveaux', value: counts.new, hint: counts.new > 0 ? 'à traiter' : undefined },
          { term: 'Lus', value: counts.read },
          { term: 'Répondus', value: counts.replied },
          { term: 'Total', value: counts.all },
        ]}
        actions={[
          {
            label: 'Formulaire public',
            href: '/contact',
            icon: ArrowTopRightOnSquareIcon,
            variant: 'secondary',
            tooltip: 'Ouvrir le formulaire de contact public',
          },
          {
            label: 'Exporter CSV',
            onClick: handleExportCsv,
            icon: ArrowDownTrayIcon,
            variant: 'primary',
            tooltip: 'Exporter les messages filtrés au format CSV',
          },
        ]}
      />

      <AdminSection tone="band" flush title="Boîte de réception">
        {/* Toolbar of the list: status chips, then search and topic. */}
        <div role="search" className="space-y-3 border-b border-line px-5 py-3 dark:border-night-line">
          <FilterChips<StatusFilter>
            label="Filtrer par statut"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'Tous', count: counts.all },
              { value: 'new', label: 'Nouveaux', count: counts.new },
              { value: 'read', label: 'Lus', count: counts.read },
              { value: 'replied', label: 'Répondus', count: counts.replied },
              { value: 'archived', label: 'Archivés', count: counts.archived },
            ]}
          />

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-80">
              <label htmlFor="contacts-search" className="sr-only">
                Rechercher un message
              </label>
              <MagnifyingGlassIcon
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
                aria-hidden="true"
              />
              <input
                id="contacts-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nom, e-mail, objet ou message…"
                className={cn(FIELD, 'w-full pl-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none')}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm p-0.5 text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
                >
                  <XMarkIcon className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <label htmlFor="contacts-topic-filter" className="sr-only">
              Filtrer par sujet
            </label>
            <Select
              id="contacts-topic-filter"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value as 'all' | ContactRequestTopic)}
              className={cn(FIELD, 'sm:w-56')}
            >
              <option value="all">Tous les sujets</option>
              {CONTACT_TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="px-5 py-8 text-xs text-ink-3 dark:text-snow-3">
            {contacts.length === 0 ? (
              <>
                Aucun message de contact pour le moment : les demandes du formulaire{' '}
                <Link href="/contact" className={EMPTY_LINK}>
                  /contact
                </Link>{' '}
                arrivent ici.
              </>
            ) : (
              <>
                Aucun message ne correspond à ces filtres.{' '}
                <button type="button" onClick={resetFilters} className={EMPTY_LINK}>
                  Réinitialiser les filtres
                </button>
              </>
            )}
          </p>
        ) : (
          <div className="overflow-x-auto table-stack">
            <table className={adminTableClass}>
              <caption className="sr-only">Messages reçus via le formulaire de contact</caption>
              <thead className={adminTheadClass}>
                <tr>
                  <th scope="col" className={adminThClass}>
                    Expéditeur
                  </th>
                  <th scope="col" className={adminThClass}>
                    Sujet &amp; Aperçu
                  </th>
                  <th scope="col" className={adminThClass}>
                    Reçu le
                  </th>
                  <th scope="col" className={adminThClass}>
                    Statut
                  </th>
                  <th scope="col" className={cn(adminThClass, 'text-right')}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className={cn(adminTbodyClass, 'bg-white')}>
                {filtered.map((item) => {
                  const statusMeta = contactStatusMeta(item.status);
                  const isNew = item.status === 'new';
                  return (
                    <tr key={item.id} className={adminRowClass}>
                      <td className={cn(adminTdClass, 'align-top')}>
                        <div className="flex items-start gap-2">
                          {/* Unread mark: a route-red dot, spelled out for screen readers. */}
                          {isNew && (
                            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" title="Message non lu">
                              <span className="sr-only">Non lu</span>
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-ink dark:text-snow">{item.fullName}</div>
                            <div className="truncate text-ink-3 dark:text-snow-3">{item.email}</div>
                          </div>
                        </div>
                      </td>

                      <td data-label="Sujet" className={cn(adminTdClass, 'max-w-md align-top')}>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="paper" size="sm">
                            {contactTopicLabel(item.topic)}
                          </Badge>
                          <span className="font-bold text-ink dark:text-snow">{item.subject}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-ink-3 dark:text-snow-3">{item.message}</p>
                      </td>

                      <td
                        data-label="Reçu le"
                        className={cn(adminTdClass, 'whitespace-nowrap align-top font-narrow font-bold uppercase tracking-wider tabular-nums text-ink-2 dark:text-snow-2')}
                      >
                        {formatDate(item.createdAt)}
                      </td>

                      <td data-label="Statut" className={cn(adminTdClass, 'whitespace-nowrap align-top')}>
                        <Badge variant={statusMeta.badgeVariant} size="sm">
                          {statusMeta.label}
                        </Badge>
                      </td>

                      <td data-label="Actions" className={cn(adminTdClass, 'whitespace-nowrap text-right align-top')}>
                        <div className="inline-flex items-center justify-end gap-2">
                          <button type="button" onClick={() => handleOpenContact(item)} className={cn(adminTextLinkClass, 'cursor-pointer')}>
                            Ouvrir
                          </button>
                          <a
                            href={`mailto:${item.email}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`}
                            aria-label={`Répondre par e-mail à ${item.fullName}`}
                            title={`Répondre à ${item.email}`}
                            className="inline-flex size-7 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
                          >
                            <EnvelopeIcon className="size-4" aria-hidden="true" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>

      <ContactDetailDialog
        contact={selectedContact}
        onClose={() => setSelectedId(null)}
        onStatusChange={handleStatusChange}
        onSaveNotes={handleSaveNotes}
        onDelete={handleDelete}
      />
    </div>
  );
}

const FIELD =
  'rounded-md border border-line bg-paper px-3 py-2 text-xs text-ink placeholder:text-ink-3 transition-colors focus:border-brand focus:bg-white focus:outline-none dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3';

const EMPTY_LINK = 'font-semibold text-brand-strong hover:underline dark:text-brand-soft';
