import { adminLayoutTitle } from '@/app/lib/page-title';

// The page is a client component: its tab title lives here.
export const metadata = adminLayoutTitle('Mot de passe du membre');

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
