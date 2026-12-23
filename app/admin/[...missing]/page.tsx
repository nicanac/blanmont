import { notFound } from 'next/navigation';

/** Any unknown back-office address: without this page, Next.js shows the public « page introuvable ». */
export default function MissingAdminPage(): never {
  notFound();
}
