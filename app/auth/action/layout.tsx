import { layoutTitle } from '@/app/lib/page-title';

// The page is a client component: its tab title lives here.
export const metadata = layoutTitle('Mot de passe et adresse e-mail');

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
