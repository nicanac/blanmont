'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ClockIcon,
  EnvelopeIcon,
  EnvelopeOpenIcon,
  InboxIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import AdminPageHeader from '@/app/admin/components/AdminPageHeader';
import Badge from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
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

interface ContactsManagerProps {
  initialContacts: ContactRequest[];
}

type StatusFilter = 'all' | ContactRequestStatus;

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(raw: string): string {
  const safe = CSV_FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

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
    const q = query.trim().toLowerCase();
    return contacts.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (topicFilter !== 'all' && item.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q)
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
      `messages_contact_blanmont_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const statusTabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'Tous', count: counts.all },
    { id: 'new', label: 'Nouveaux', count: counts.new },
    { id: 'read', label: 'Lus', count: counts.read },
    { id: 'replied', label: 'Répondus', count: counts.replied },
    { id: 'archived', label: 'Archivés', count: counts.archived },
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        sheet="Feuille · Messagerie Club"
        title="Messages de Contact"
        badge={{ icon: EnvelopeIcon, label: 'Boîte de réception' }}
        description={
          <span>
            Demandes reçues via le formulaire public{' '}
            <code className="font-mono text-xs text-brand">/contact</code>. Ouvrez un message pour
            le marquer lu, ajouter des notes internes ou répondre par e-mail.
          </span>
        }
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-md border border-line bg-white p-4 shadow-xs dark:border-night-line dark:bg-night-2">
          <div className="flex items-center justify-between">
            <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Nouveaux
            </span>
            <span className="flex size-7 items-center justify-center rounded-sm border border-ambre/30 bg-ambre/15 text-ambre-ink dark:text-ambre">
              <ClockIcon className="size-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-ink sm:text-3xl dark:text-snow">
              {counts.new}
            </span>
            {counts.new > 0 && (
              <Badge variant="warning" size="sm">
                À traiter
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">Messages non encore ouverts</p>
        </div>

        <div className="rounded-md border border-line bg-white p-4 shadow-xs dark:border-night-line dark:bg-night-2">
          <div className="flex items-center justify-between">
            <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Lus
            </span>
            <span className="flex size-7 items-center justify-center rounded-sm border border-hydro/30 bg-hydro-tint text-hydro dark:bg-hydro/15 dark:text-hydro-soft">
              <EnvelopeOpenIcon className="size-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-ink sm:text-3xl dark:text-snow">
              {counts.read}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">Consultés par le comité</p>
        </div>

        <div className="rounded-md border border-line bg-white p-4 shadow-xs dark:border-night-line dark:bg-night-2">
          <div className="flex items-center justify-between">
            <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Répondus
            </span>
            <span className="flex size-7 items-center justify-center rounded-sm border border-vert/30 bg-vert-tint text-vert-strong dark:bg-vert/15 dark:text-vert-vif">
              <CheckCircleIcon className="size-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-ink sm:text-3xl dark:text-snow">
              {counts.replied}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">Suivi clôturé avec réponse</p>
        </div>

        <div className="rounded-md border border-line bg-white p-4 shadow-xs dark:border-night-line dark:bg-night-2">
          <div className="flex items-center justify-between">
            <span className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Total
            </span>
            <span className="flex size-7 items-center justify-center rounded-sm border border-line bg-paper-2 text-ink dark:border-night-line dark:bg-night-3 dark:text-snow">
              <InboxIcon className="size-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums text-ink sm:text-3xl dark:text-snow">
              {counts.all}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">Historique des demandes</p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div role="search" className="rounded-md border border-line bg-white p-4 shadow-xs space-y-4 dark:border-night-line dark:bg-night-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer par statut">
          {statusTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-full border px-3.5 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                  active
                    ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                    : 'border-line bg-paper text-ink-2 hover:border-ink dark:border-night-line dark:bg-night dark:text-snow-2 dark:hover:border-snow-2'
                }`}
              >
                <span>{tab.label}</span>
                <span className="tabular-nums opacity-80">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
          <div className="relative">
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
              placeholder="Rechercher par nom, e-mail, objet ou message…"
              className="w-full min-h-[42px] rounded-sm border border-line bg-paper-2 pl-9 pr-9 py-2 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand caret-brand dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow cursor-pointer"
              >
                <XMarkIcon className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div>
            <label htmlFor="contacts-topic-filter" className="sr-only">
              Filtrer par sujet
            </label>
            <select
              id="contacts-topic-filter"
              value={topicFilter}
              onChange={(e) =>
                setTopicFilter(e.target.value as 'all' | ContactRequestTopic)
              }
              className="ign-select w-full min-h-[42px] rounded-sm border border-line bg-paper-2 px-3 py-2 text-sm font-medium text-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night dark:text-snow"
            >
              <option value="all">Tous les sujets</option>
              {CONTACT_TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Messages Table or Empty State */}
      {filtered.length === 0 ? (
        <div className="corner-ticks rounded-md border border-line bg-white p-10 text-center dark:border-night-line dark:bg-night-2">
          <EnvelopeIcon
            className="mx-auto size-9 text-ink-3 dark:text-snow-3"
            aria-hidden="true"
          />
          <h2 className="mt-3 font-semiwide text-lg font-extrabold uppercase text-ink dark:text-snow">
            {contacts.length === 0
              ? 'Aucun message de contact pour le moment'
              : 'Aucun message ne correspond à ces filtres'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-2 dark:text-snow-2">
            {contacts.length === 0
              ? 'Les demandes envoyées depuis le formulaire public /contact apparaîtront ici.'
              : 'Modifiez votre recherche ou réinitialisez les filtres pour afficher tous les messages.'}
          </p>
          {contacts.length > 0 && (
            <div className="mt-5">
              <Button
                type="button"
                variant="admin-secondary"
                size="sm"
                onClick={() => {
                  setStatusFilter('all');
                  setTopicFilter('all');
                  setQuery('');
                }}
              >
                Réinitialiser les filtres
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="table-stack overflow-hidden rounded-md border border-line bg-white shadow-xs dark:border-night-line dark:bg-night-2">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-paper-2 font-narrow text-xs font-bold uppercase tracking-[0.09em] text-ink-3 dark:border-night-line dark:bg-night-3 dark:text-snow-3">
                <th className="px-4 py-3">Expéditeur</th>
                <th className="px-4 py-3">Sujet &amp; Aperçu</th>
                <th className="px-4 py-3">Reçu le</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line dark:divide-night-line">
              {filtered.map((item) => {
                const statusMeta = contactStatusMeta(item.status);
                const isNew = item.status === 'new';
                return (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-paper/70 dark:hover:bg-night-3/60 ${
                      isNew ? 'bg-brand-tint/20 dark:bg-brand/5' : ''
                    }`}
                  >
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-start gap-2.5">
                        {isNew && (
                          <span
                            className="mt-1.5 size-2 shrink-0 rounded-full bg-brand"
                            title="Message non lu"
                            aria-label="Non lu"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-ink dark:text-snow">
                            {item.fullName}
                          </div>
                          <div className="text-xs text-ink-3 truncate dark:text-snow-3">
                            {item.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td data-label="Sujet" className="px-4 py-3.5 align-top max-w-md">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="paper" size="sm">
                          {contactTopicLabel(item.topic)}
                        </Badge>
                        <span className="font-bold text-ink dark:text-snow">
                          {item.subject}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-ink-2 dark:text-snow-2">
                        {item.message}
                      </p>
                    </td>

                    <td
                      data-label="Reçu le"
                      className="px-4 py-3.5 align-top whitespace-nowrap font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3"
                    >
                      {formatDate(item.createdAt)}
                    </td>

                    <td data-label="Statut" className="px-4 py-3.5 align-top whitespace-nowrap">
                      <Badge variant={statusMeta.badgeVariant} size="sm">
                        {statusMeta.label}
                      </Badge>
                    </td>

                    <td data-label="Actions" className="px-4 py-3.5 align-top whitespace-nowrap text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="admin-secondary"
                          size="sm"
                          onClick={() => handleOpenContact(item)}
                        >
                          Ouvrir
                        </Button>
                        <a
                          href={`mailto:${item.email}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`}
                          aria-label={`Répondre par e-mail à ${item.fullName}`}
                          title={`Répondre à ${item.email}`}
                          className="inline-flex size-9 items-center justify-center rounded-md border border-line bg-white text-ink-2 transition-colors hover:border-brand hover:text-brand dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-brand-soft dark:hover:text-brand-soft"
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
