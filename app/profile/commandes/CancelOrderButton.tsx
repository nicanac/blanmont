'use client';

import React, { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/Button';
import { cancelMyOrderAction } from './actions';

/** "Annuler" beside "Payer" on an unpaid order; confirms first, then refreshes the list. */
export default function CancelOrderButton({ orderId }: { orderId: string }): React.ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleCancel = (): void => {
    if (!window.confirm('Annuler cette commande ? Cette action est définitive.')) return;
    startTransition(async () => {
      const res = await cancelMyOrderAction(orderId);
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success('Commande annulée');
      router.refresh();
    });
  };

  return (
    <Button type="button" variant="outline" onClick={handleCancel} isLoading={isPending}>
      Annuler
    </Button>
  );
}
