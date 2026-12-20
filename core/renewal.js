// When to renew a document (Documents, December 15), from commons' DocumentRenewalRules
// standard list (commons 1.18.1; the rows are seeded in db/v2/schema.sql). Each rule comes
// from the issuer's own page; empty means the page doesn't say, and nothing here guesses.

/** @typedef {{ id: number, type: string, place: string, variant: string, years: number | null, earliestMonths: number | null, leadDays: number | null, online: number | null, url: string | null, source: string, checked: string, notes: string | null }} RenewalRule */

/** The programs a document type has, when it has several (Trusted Traveler): you pick one. @param {RenewalRule[]} rules @param {string} type @param {string | null} place */
export const variantsOf = (rules, type, place) => rules.filter((r) => r.type === type && r.place === place && r.variant !== 'Standard').map((r) => r.variant);

/**
 * The rule for a document: its type and issuer, and the program you picked where a type has
 * several. Null when commons has none, or a program is needed and none is picked.
 * @param {RenewalRule[]} rules @param {string} type @param {string | null} place @param {string | null} [variant]
 */
export function ruleFor(rules, type, place, variant) {
  const same = rules.filter((r) => r.type === type && r.place === place);
  if (!same.length) return null;
  if (variantsOf(rules, type, place).length) return same.find((r) => r.variant === variant) ?? null;
  return same.find((r) => r.variant === 'Standard') ?? null;
}

/**
 * Days before it expires to start renewing, as the rule gives it: the issuer's processing
 * time, or else how early it allows a renewal (months, as days). Null when it says neither.
 * @param {RenewalRule | null} rule
 */
export function leadFor(rule) {
  if (rule?.leadDays != null) return rule.leadDays;
  if (rule?.earliestMonths != null) return Math.round(rule.earliestMonths * 30.44);
  return null;
}

/** Only for showing Renew soon when neither you nor commons gave a lead: six months. Never stored. */
export const SHOW_SOON_DAYS = 180;
