'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  EnvelopeIcon,
  PhoneIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import Badge from '@/app/components/ui/Badge';
import { Button } from '@/app/components/ui/Button';
import {
  CONTACT_STATUSES,
  contactStatusMeta,
  contactTopicLabel,
} from '@/app/constants/contact';
import type { ContactRequest, ContactRequestStatus } from '@/app/types';

interface ContactDetailDialogProps {
  contact: ContactRequest | null;
  onClose: () => void;
  onStatusChange: (id: string, status: ContactRequestStatus) => Promise<boolean>;
  onSaveNotes: (id: string, adminNotes: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

function formatBrusselsDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-BE', {
      timeZone: 'Europe/Brussels',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function ContactDetailDialog({
  contact,
  onClose,
  onStatusChange,
  onSaveNotes,
  onDelete,
}: ContactDetailDialogProps): React.ReactElement {
  const titleId = useId();
  const notesId = useId();
  const confirmHintId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);

  const [syncedId, setSyncedId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  if ((contact?.id ?? null) !== syncedId) {
    setSyncedId(contact?.id ?? null);
    setNotes(contact?.adminNotes ?? '');
    setConfirmingDelete(false);
    setIsDeleting(false);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (contact) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [contact]);

  // Progressive enhancement: light dismiss for browsers lacking native closedby="any".
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent): boolean => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent): void => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent): void => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  useEffect(() => {
    if (confirmingDelete) {
      cancelDeleteRef.current?.focus();
    }
  }, [confirmingDelete]);

  const handleClose = (): void => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    setConfirmingDelete(false);
    onClose();
  };

  const requestClose = (): void => {
    const dialog = dialogRef.current;
    if (dialog && typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      handleClose();
    }
  };

  const handleStatusClick = async (nextStatus: ContactRequestStatus): Promise<void> => {
    if (!contact || contact.status === nextStatus) return;
    setIsUpdatingStatus(true);
    await onStatusChange(contact.id, nextStatus);
    setIsUpdatingStatus(false);
  };

  const handleSaveNotes = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!contact) return;
    setIsSavingNotes(true);
    await onSaveNotes(contact.id, notes);
    setIsSavingNotes(false);
  };

  const handleConfirmDelete = async (): Promise<void> => {
    if (!contact) return;
    setIsDeleting(true);
    const ok = await onDelete(contact.id);
    setIsDeleting(false);
    if (ok) {
      requestClose();
    }
  };

  const statusMeta = contact ? contactStatusMeta(contact.status) : null;
  const mailtoHref = contact
    ? `mailto:${contact.email}?subject=${encodeURIComponent(`Re: ${contact.subject}`)}`
    : '#';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-[min(100%-2rem,42rem)] max-h-[90dvh] overflow-y-auto rounded-md border border-ink bg-white p-0 text-ink shadow-2xl backdrop:bg-night/60 dark:border-night-line-strong dark:bg-night-2 dark:text-snow"
    >
      {contact && statusMeta && (
        <div className="flex flex-col">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-line bg-paper px-6 py-5 dark:border-night-line dark:bg-night">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="paper" size="sm">
                  {contactTopicLabel(contact.topic)}
                </Badge>
                <Badge variant={statusMeta.badgeVariant} size="sm">
                  {statusMeta.label}
                </Badge>
                <span className="font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3">
                  Reçu le {formatBrusselsDateTime(contact.createdAt)}
                </span>
              </div>
              <h1
                id={titleId}
                className="font-semiwide text-xl font-extrabold uppercase leading-tight text-ink dark:text-snow"
              >
                {contact.subject}
              </h1>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Fermer"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-line bg-white text-ink-3 transition-colors hover:border-ink hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-3 dark:hover:border-snow-2 dark:hover:text-snow cursor-pointer"
            >
              <XMarkIcon className="size-5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-6 p-6">
            {/* Sender Info */}
            <div className="grid gap-3 rounded-md border border-line bg-paper-2 p-4 text-sm sm:grid-cols-2 dark:border-night-line dark:bg-night-3">
              <div>
                <p className="font-narrow text-[11px] font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                  Expéditeur
                </p>
                <p className="mt-0.5 font-bold text-ink dark:text-snow">{contact.fullName}</p>
              </div>
              <div className="space-y-1">
                <p className="font-narrow text-[11px] font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                  Coordonnées
                </p>
                <a
                  href={mailtoHref}
                  className="flex items-center gap-1.5 font-medium text-brand-strong underline-offset-4 hover:underline dark:text-brand-soft"
                >
                  <EnvelopeIcon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{contact.email}</span>
                </a>
                {contact.phone && (
                  <a
                    href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                    className="flex items-center gap-1.5 font-medium tabular-nums text-ink-2 underline-offset-4 hover:underline dark:text-snow-2"
                  >
                    <PhoneIcon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{contact.phone}</span>
                  </a>
                )}
              </div>
              {contact.repliedAt && (
                <div className="sm:col-span-2 border-t border-line pt-2.5 text-xs text-vert-strong dark:border-night-line dark:text-vert-vif">
                  Réponse enregistrée le {formatBrusselsDateTime(contact.repliedAt)}
                  {contact.repliedBy ? ` par ${contact.repliedBy}` : ''}.
                </div>
              )}
            </div>

            {/* Message Body */}
            <div>
              <h2 className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                Message
              </h2>
              <div className="mt-2 rounded-md border border-line bg-white p-4 text-sm leading-relaxed whitespace-pre-wrap text-ink dark:border-night-line dark:bg-night dark:text-snow">
                {contact.message}
              </div>
            </div>

            {/* Status & Reply Actions */}
            <div className="space-y-3 border-t border-line pt-5 dark:border-night-line">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                  Statut du traitement
                </span>
                <a
                  href={mailtoHref}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-brand px-3.5 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.07em] text-white transition-colors hover:bg-brand-strong"
                >
                  <EnvelopeIcon className="size-4" aria-hidden="true" />
                  <span>Répondre par e-mail</span>
                </a>
              </div>
              <div className="flex flex-wrap gap-2">
                {CONTACT_STATUSES.map((item) => {
                  const active = contact.status === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isUpdatingStatus || active}
                      onClick={() => handleStatusClick(item.id)}
                      className={`min-h-[38px] rounded-md border px-3 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.07em] transition-colors cursor-pointer disabled:cursor-default ${
                        active
                          ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                          : 'border-line bg-paper text-ink-2 hover:border-ink hover:text-ink dark:border-night-line dark:bg-night dark:text-snow-2 dark:hover:border-snow-2'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Internal Admin Notes */}
            <form onSubmit={handleSaveNotes} className="space-y-2.5 border-t border-line pt-5 dark:border-night-line">
              <label
                htmlFor={notesId}
                className="block font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3"
              >
                Notes internes du comité
              </label>
              <textarea
                id={notesId}
                rows={3}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Suivi interne, personne ayant répondu, décision…"
                className="w-full rounded-md border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand caret-brand dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3"
              />
              <div className="flex items-center justify-between gap-3 pt-1">
                <Button
                  type="submit"
                  variant="admin-secondary"
                  size="sm"
                  isLoading={isSavingNotes}
                >
                  Enregistrer les notes
                </Button>

                {!confirmingDelete ? (
                  <Button
                    type="button"
                    variant="admin-danger"
                    size="sm"
                    leftIcon={TrashIcon}
                    onClick={() => setConfirmingDelete(true)}
                  >
                    Supprimer
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span id={confirmHintId} className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
                      Suppression définitive&nbsp;?
                    </span>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      isLoading={isDeleting}
                      aria-describedby={confirmHintId}
                      onClick={handleConfirmDelete}
                    >
                      Confirmer
                    </Button>
                    <Button
                      ref={cancelDeleteRef}
                      type="button"
                      variant="admin-secondary"
                      size="sm"
                      onClick={() => setConfirmingDelete(false)}
                    >
                      Annuler
                    </Button>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </dialog>
  );
}
