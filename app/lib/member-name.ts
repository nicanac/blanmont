/**
 * Member names (#362). A member is stored with `firstName` + `lastName`, and `name` stays the display
 * name ("Prénom Nom") that every public page already reads. Members created before the split only have
 * `name`: their parts are derived on the fly until an admin saves the form once.
 */

interface NameFields {
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

export interface NameParts {
  firstName: string;
  lastName: string;
}

const clean = (v: string | null | undefined): string => (v ?? '').trim().replace(/\s+/g, ' ');

/** "Prénom Nom" for display. */
export function composeMemberName(firstName: string | null | undefined, lastName: string | null | undefined): string {
  return [clean(firstName), clean(lastName)].filter(Boolean).join(' ');
}

/**
 * Best guess for a member that only has a full name: the first word is the first name, the rest is the
 * last name ("Jean Van Den Broeck" → Jean / Van Den Broeck). An admin corrects the odd ones in the form.
 */
export function splitMemberName(name: string | null | undefined): NameParts {
  const [first = '', ...rest] = clean(name).split(' ');
  return { firstName: first, lastName: rest.join(' ') };
}

/** The stored parts when there are any, else the guess from `name`. */
export function memberNameParts(member: NameFields): NameParts {
  const firstName = clean(member.firstName);
  const lastName = clean(member.lastName);
  if (firstName || lastName) return { firstName, lastName };
  return splitMemberName(member.name);
}

/** Directory order: last name, then first name, accents and case ignored. */
export function compareMembersByLastName(a: NameFields, b: NameFields): number {
  const pa = memberNameParts(a);
  const pb = memberNameParts(b);
  const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
  return collator.compare(pa.lastName, pb.lastName) || collator.compare(pa.firstName, pb.firstName);
}
