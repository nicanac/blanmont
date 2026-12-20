/** Shown inside the admin layout while a section streams in, so the sidebar never blinks away. */
export default function AdminLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-4 p-6">
      <span className="sr-only">Chargement…</span>
      <div className="h-8 w-1/3 animate-pulse rounded-sm bg-paper-2 dark:bg-night-3" />
      <div className="h-40 animate-pulse rounded-sm bg-paper-2 dark:bg-night-3" />
      <div className="h-40 animate-pulse rounded-sm bg-paper-2 dark:bg-night-3" />
    </div>
  );
}
