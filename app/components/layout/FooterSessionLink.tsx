'use client';

import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { FOOTER_LINK_CLASS } from './FooterColumn';

/**
 * Last entry of the footer "Espace membre" column, read from the session: "Se connecter" for
 * visitors, "Se déconnecter" for signed-in members (#301). Renders nothing until the session
 * is known, so a member never sees a sign-in link flash by.
 */
export default function FooterSessionLink(): React.JSX.Element | null {
  const { isAuthenticated, isLoading, logout } = useAuth();

  if (isLoading) return null;

  if (isAuthenticated) {
    return (
      <button type="button" onClick={() => logout()} className={`${FOOTER_LINK_CLASS} cursor-pointer`}>
        Se déconnecter
      </button>
    );
  }

  return (
    <Link href="/login" className={FOOTER_LINK_CLASS}>
      Se connecter
    </Link>
  );
}
