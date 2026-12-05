/**
 * A rough strength reading of a new password (/auth/action), for the four-segment meter only:
 * Firebase still enforces its own rule (6 characters) and nothing is refused on this score.
 * No dependency: length and character variety, with the obvious patterns marked « faible ».
 */

export type PasswordStrengthLevel = 0 | 1 | 2 | 3 | 4;

export const PASSWORD_STRENGTH_LABEL: Record<Exclude<PasswordStrengthLevel, 0>, string> = {
  1: 'faible',
  2: 'moyen',
  3: 'bon',
  4: 'fort',
};

/** Words and runs that make a password easy to guess whatever its length. */
const COMMON = ['password', 'motdepasse', 'azerty', 'qwerty', 'blanmont', 'velo', 'cyclo', '123456', 'abcdef'];

/** Kinds of characters used: lower case, upper case, digits, anything else. */
function variety(password: string): number {
  return [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
}

function isSequence(password: string): boolean {
  if (password.length < 4) return false;
  const codes = [...password.toLowerCase()].map((c) => c.charCodeAt(0));
  const step = codes[1] - codes[0];
  return Math.abs(step) === 1 && codes.every((code, i) => i === 0 || code - codes[i - 1] === step);
}

/** 0 for an empty field, else 1 (faible) to 4 (fort). */
export function passwordStrength(password: string): PasswordStrengthLevel {
  if (!password) return 0;
  if (password.length < 6) return 1;
  const lower = password.toLowerCase();
  if (/^(.)\1+$/.test(password) || isSequence(password) || COMMON.some((word) => lower.includes(word))) return 1;

  const kinds = variety(password);
  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;
  if (kinds >= 2) points += 1;
  if (kinds >= 3) points += 1;
  return Math.max(1, Math.min(4, points)) as PasswordStrengthLevel;
}

/** One hint for what would make the password stronger, none once it is « fort ». */
export function passwordStrengthHint(password: string, level: PasswordStrengthLevel): string {
  if (level === 0 || level === 4) return '';
  if (password.length < 12) return 'Allongez-le : 12 caractères ou plus.';
  if (variety(password) < 3) return 'Mélangez majuscules, chiffres ou symboles.';
  return 'Évitez les mots et suites évidents.';
}
