import { adminLayoutTitle } from '@/app/lib/page-title';

// The page is a client component: its tab title lives here.
export const metadata = adminLayoutTitle('Équipements Club');

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
