import { redirect } from 'next/navigation';

/** The route sheet editor moved into the back office (Traces & Parcours). */
export default async function TraceEditRedirect({ params }: { params: Promise<{ id: string }> }): Promise<never> {
  const { id } = await params;
  redirect(`/admin/traces/${encodeURIComponent(id)}/edit`);
}
