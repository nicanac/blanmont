'use client';

import Link from 'next/link';
import { PencilSquareIcon, PhotoIcon } from '@heroicons/react/24/outline';
import { useAuth } from '@/app/context/AuthContext';
import { useMyAdminAccess } from '@/app/admin/components/useMyAdminAccess';
import { uploadMapPreview, generateMapPreview } from '@/app/actions/traces';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';

interface AdminTraceToolsProps {
  traceId: string;
  /** Komoot can give a picture of the route; other services use the generated map image. */
  canGenerateFromKomoot: boolean;
  /** True when the route carries a polyline that can render a static map preview. */
  hasPolyline?: boolean;
}

/**
 * Back-office shortcuts on a route sheet. Rendered for full admins and delegated
 * `traces` section officers (#309): the page itself is static, so the check uses the
 * client session; the server actions check section access again.
 */
export default function AdminTraceTools({
  traceId,
  canGenerateFromKomoot,
  hasPolyline = false,
}: AdminTraceToolsProps): React.ReactElement | null {
  const { user, isAdmin } = useAuth();
  const access = useMyAdminAccess(isAdmin ? null : user?.id);
  const canManageTraces = Boolean(isAdmin || access?.sections.includes('traces'));
  if (!canManageTraces) return null;

  return (
    <section
      aria-labelledby="trace-admin-titre"
      className="space-y-4 rounded-md border border-dashed border-line-strong bg-paper-2 p-5 dark:border-night-line-strong dark:bg-night-3"
    >
      <h2 id="trace-admin-titre" className="font-narrow text-xs font-bold uppercase tracking-[0.12em] text-ink-2 dark:text-snow-2">
        Outils administrateur
      </h2>

      <Link href={`/admin/traces/${traceId}/edit`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-full')}>
        <PencilSquareIcon className="size-4" aria-hidden="true" />
        Modifier le parcours
      </Link>

      <form action={uploadMapPreview} className="space-y-2 border-t border-line pt-4 dark:border-night-line">
        <input type="hidden" name="traceId" value={traceId} />
        <label htmlFor="trace-apercu-url" className="block font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
          Image de la carte (URL)
        </label>
        <input
          id="trace-apercu-url"
          type="url"
          name="imageUrl"
          required
          placeholder="https://…"
          className="min-h-11 w-full rounded-md border border-line bg-white px-3 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3"
        />
        <button type="submit" className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'w-full')}>
          <PhotoIcon className="size-4" aria-hidden="true" />
          Enregistrer l’image
        </button>
      </form>

      {(canGenerateFromKomoot || hasPolyline) && (
        <form action={generateMapPreview} className="border-t border-line pt-4 dark:border-night-line">
          <input type="hidden" name="traceId" value={traceId} />
          <button type="submit" className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'w-full')}>
            {canGenerateFromKomoot ? 'Reprendre l’image Komoot' : 'Générer l’aperçu carte'}
          </button>
        </form>
      )}
    </section>
  );
}