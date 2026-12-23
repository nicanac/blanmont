import { adminLayoutTitle } from '@/app/lib/page-title';

// The page is a client component: its tab title lives here.
export const metadata = adminLayoutTitle('Ajouter une trace');

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
