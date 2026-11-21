// Clear the pile's switch (round 12; app/Pile.jsx): the section whose unread pile is open,
// or null. Kept apart from the sheet, which loads the first time it opens. PILE_AT: how
// many unread a section has before it offers to clear them.

import { signal } from '@preact/signals';

export const pileOpen = signal(/** @type {string | null} */ (null));
export const PILE_AT = 20;

/** Whether a section's unread count is a pile worth offering to clear. @param {number | null | undefined} n */
export const pileFor = (n) => (n ?? 0) >= PILE_AT;
