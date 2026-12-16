// Seymour's plans, in one place (income plan, decided December 15, M15; docs/decisions/0007).
// Every module and feature is free; nothing here is offered yet (offered: false), and nothing
// in the app shows it. When Adam reopens the income work, prices and perks change here and
// nowhere else. Prices are US dollars; yearly comes first, as the plan says.

/** Days a plan keeps working after its pass ends, while a renewal goes through. */
export const GRACE_DAYS = 14;

/**
 * @typedef {{ id: 'supporter' | 'plus', offered: boolean, prices: { once?: number, yearly?: number, monthly?: number }, payWhatYouWant?: boolean, perks: string[] }} Plan
 * perks: what it adds, as ids (each a word key once it's shown); never anything taken from free.
 */

/** @type {Plan[]} */
export const PLANS = [
  // Supporter: pay what you want, for thanks and small touches; everything stays free.
  { id: 'supporter', offered: false, payWhatYouWant: true, prices: { once: 25, yearly: 30, monthly: 3 }, perks: ['thanks', 'themes', 'icon'] },
  // Plus: extras that run on Seymour's servers (never reading, sync, privacy or accessibility).
  { id: 'plus', offered: false, prices: { yearly: 36 }, perks: ['server-extras'] },
];

/** A plan by id. @param {string} id */
export const plan = (id) => PLANS.find((p) => p.id === id) ?? null;
