// Clear the pile's switch (round 12; app/Pile.jsx): the section whose unread pile is open,
// or null. Kept apart from the sheet, which loads the first time it opens. PILE_AT: how
// many unread a section has before it offers to clear them: one, so a count is never the cue
// (the module research, Feed: text quick win 12; it was 20 until November 26).

import { signal } from '@preact/signals';

export const pileOpen = signal(/** @type {string | null} */ (null));
export const PILE_AT = 1;

/** Whether a section has anything to go through one at a time. @param {number | null | undefined} n */
export const pileFor = (n) => (n ?? 0) >= PILE_AT;
