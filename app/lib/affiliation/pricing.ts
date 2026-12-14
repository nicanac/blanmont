import type {
  AffiliationApplicant,
  AffiliationConfig,
  AffiliationFamilyMember,
  AffiliationQuote,
  AffiliationQuoteLine,
  AffiliationTariffKind,
} from '@/app/types/affiliation';

/** Client-safe: the estimate of a bulletin, from the tariffs the admin set. Amounts in cents. */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const toCents = (euros: number): number => Math.round(euros * 100);

/** Age reached on 31 December of `season` (the rule the FFBC tariffs use); null without a usable date. */
export function ageInSeason(birthDate: string | undefined, season: number): number | null {
  const m = birthDate ? ISO_DATE.exec(birthDate) : null;
  return m ? season - Number(m[1]) : null;
}

/** Age on `today` in Brussels' calendar; null without a usable date. */
export function ageOn(birthDate: string | undefined, today: Date = new Date()): number | null {
  const m = birthDate ? ISO_DATE.exec(birthDate) : null;
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(today).split('-').map(Number);
  let age = parts[0] - y;
  if (parts[1] < mo || (parts[1] === mo && parts[2] < d)) age -= 1;
  return age;
}

export interface QuoteInput {
  applicant: Pick<AffiliationApplicant, 'birthDate' | 'membershipType' | 'firstName'>;
  family: ReadonlyArray<Pick<AffiliationFamilyMember, 'birthDate' | 'firstName'>>;
  jerseys: number;
}

const euro = (cents: number): string =>
  new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' }).format(cents / 100);

export const formatEuros = euro;

/** The tariff one person alone pays: sympathisant, youth (by age in the season) or single. */
function singleTariff(config: AffiliationConfig, birthDate: string | undefined, supporter: boolean): AffiliationTariffKind {
  const { tariffs } = config;
  if (supporter && tariffs.supporter.enabled) return 'supporter';
  const age = ageInSeason(birthDate, config.season);
  if (tariffs.youth.enabled && age !== null && age < config.youthAge) return 'youth';
  if (tariffs.single.enabled) return 'single';
  return tariffs.family.enabled ? 'family' : 'supporter';
}

/**
 * Estimate of a bulletin: several people → the family tariff (base + supplement per extra member)
 * when it is on, else one single tariff each; one person → sympathisant, youth or single. Jerseys
 * are added at the jersey price, at most one per person.
 */
export function quoteAffiliation(config: AffiliationConfig, input: QuoteInput): AffiliationQuote {
  const people = 1 + input.family.length;
  const lines: AffiliationQuoteLine[] = [];
  let tariff: AffiliationTariffKind;

  if (people > 1 && config.tariffs.family.enabled) {
    tariff = 'family';
    const t = config.tariffs.family;
    lines.push({ label: `${t.label} (${people} membres)`, amount: toCents(t.amount) });
    const extra = people - 1;
    if (extra > 0 && (t.perExtraMember ?? 0) > 0) {
      lines.push({
        label: `${extra} membre${extra > 1 ? 's' : ''} supplémentaire${extra > 1 ? 's' : ''} × ${euro(toCents(t.perExtraMember ?? 0))}`,
        amount: toCents((t.perExtraMember ?? 0) * extra),
      });
    }
  } else {
    tariff = singleTariff(config, input.applicant.birthDate, input.applicant.membershipType === 'supporter');
    lines.push({ label: config.tariffs[tariff].label, amount: toCents(config.tariffs[tariff].amount) });
    for (const member of input.family) {
      const kind = singleTariff(config, member.birthDate, false);
      lines.push({ label: `${config.tariffs[kind].label} · ${member.firstName}`, amount: toCents(config.tariffs[kind].amount) });
    }
  }

  const jerseys = config.jersey.enabled ? Math.max(0, Math.min(Math.trunc(input.jerseys) || 0, people)) : 0;
  if (jerseys > 0) {
    lines.push({
      label: `${config.jersey.label} × ${jerseys}`,
      amount: toCents(config.jersey.price) * jerseys,
    });
  }

  return { tariff, lines, total: lines.reduce((sum, l) => sum + l.amount, 0) };
}
