/** What a member reads when a number cannot be dialled. */
export const PHONE_ERROR = 'Numéro de téléphone invalide (ex. 0470 12 34 56 ou +32 470 12 34 56).';

/**
 * A number someone can dial: digits with the usual separators, 8 to 15 of them (E.164 holds at
 * most 15; the shortest Belgian landline has 9 with its zero). An empty field is not a number.
 */
export function isPhoneNumber(value: string): boolean {
  const text = value.trim();
  if (!/^(?:\+|00)?[\d\s./()-]+$/.test(text)) return false;
  const digits = text.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}
