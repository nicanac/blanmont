import { redirect } from 'next/navigation';

/**
 * Old standalone page: it duplicated the « 1ère connexion » tab of /login, which also handles a
 * forgotten password. Kept as a redirect so bookmarks and e-mails still work.
 */
export default function ForgotPasswordPage(): never {
  redirect('/login?mode=activate');
}
