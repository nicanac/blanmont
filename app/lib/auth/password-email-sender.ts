/**
 * Address the « choose your password » e-mail comes from: Firebase's default sender for the
 * project (Authentication → Templates). Shown to members so they can find it in their spam folder.
 * Null when the project is not configured. Client-safe.
 */
export const PASSWORD_EMAIL_SENDER: string | null = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
  ? `noreply@${process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN}`
  : null;
