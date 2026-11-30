'use client';

import React, { useState, useTransition } from 'react';
import { TrashIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { cn } from '@/app/utils/cn';
import { buttonVariants } from '@/app/components/ui/Button';
import { adminRowActionClass } from './AdminRowActions';

export interface AdminDeleteButtonProps {
  /**
   * REST endpoint to call with DELETE method (e.g. `/api/admin/blog/${id}`)
   */
  endpoint?: string;
  /**
   * Alternatively, an async action function to execute
   */
  onDelete?: () => Promise<void>;
  /**
   * Name or title of the item to delete for notifications
   */
  itemTitle?: string;
  successMessage?: string;
  errorMessage?: string;
  confirmStyle?: 'inline' | 'button-with-prompt';
  confirmPrompt?: string;
  redirectOnSuccess?: string;
  className?: string;
  ariaLabel?: string;
}

export default function AdminDeleteButton({
  endpoint,
  onDelete,
  itemTitle,
  successMessage = 'Élément supprimé avec succès.',
  errorMessage = 'Erreur lors de la suppression.',
  confirmStyle = 'inline',
  confirmPrompt = 'Êtes-vous sûr de vouloir supprimer cet élément ?',
  redirectOnSuccess,
  className = '',
  ariaLabel = 'Supprimer',
}: AdminDeleteButtonProps): React.ReactElement {
  const [isDeleting, setIsDeleting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const executeDelete = async (): Promise<void> => {
    setIsDeleting(true);
    try {
      if (endpoint) {
        const response = await fetch(endpoint, { method: 'DELETE' });
        if (!response.ok) {
          throw new Error('Échec de la requête');
        }
      } else if (onDelete) {
        await onDelete();
      }

      toast.success(itemTitle ? `${itemTitle} supprimé avec succès.` : successMessage);

      if (redirectOnSuccess) {
        router.push(redirectOnSuccess);
      } else {
        router.refresh();
      }
    } catch (error) {
      console.error('Delete error:', error);
      toast.error(errorMessage);
    } finally {
      setIsDeleting(false);
      setShowConfirm(false);
    }
  };

  const handlePromptDelete = () => {
    if (!confirm(confirmPrompt)) return;
    startTransition(async () => {
      await executeDelete();
    });
  };

  if (confirmStyle === 'button-with-prompt') {
    return (
      <button
        type="button"
        onClick={handlePromptDelete}
        disabled={isDeleting || isPending}
        className={cn(buttonVariants({ variant: 'admin-danger', size: 'sm' }), className)}
        aria-label={ariaLabel}
      >
        <TrashIcon className="h-4 w-4" aria-hidden="true" />
        <span>{isDeleting || isPending ? 'Suppression…' : 'Supprimer'}</span>
      </button>
    );
  }

  if (showConfirm) {
    return (
      <div className="flex items-center gap-1.5" role="group" aria-label={`${ariaLabel} : confirmation`}>
        <button
          type="button"
          onClick={executeDelete}
          disabled={isDeleting}
          className={buttonVariants({ variant: 'admin-danger', size: 'sm' })}
        >
          {isDeleting ? 'Suppression…' : 'Oui'}
        </button>
        <button
          type="button"
          onClick={() => setShowConfirm(false)}
          className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
        >
          Non
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setShowConfirm(true)}
      className={cn(adminRowActionClass, 'hover:border-brand/30 hover:bg-brand-tint hover:text-brand-strong', className)}
      title={ariaLabel}
      aria-label={ariaLabel}
    >
      <TrashIcon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
