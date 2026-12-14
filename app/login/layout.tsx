import type { Metadata } from 'next';

// The login page is a client component; its title and description live here.
export const metadata: Metadata = {
  title: 'Espace Peloton, connexion des membres',
  description:
    'Connexion à l’espace membre du CC Saint-Martin Blanmont : inscriptions aux sorties, sondage, carte de membre et commandes.',
};

export default function LoginLayout({ children }: { children: React.ReactNode }): React.ReactElement {
  return <>{children}</>;
}
