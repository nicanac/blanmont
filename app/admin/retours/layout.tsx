import { adminLayoutTitle } from '@/app/lib/page-title';

// The page is a client component: its tab title lives here.
export const metadata = adminLayoutTitle('Retours visuels');

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
