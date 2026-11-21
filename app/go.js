// Go anywhere's switch (round 9, item 3): open or not. Kept apart from the sheet itself
// (app/GoAnywhere.jsx), which loads the first time it opens, so the first download stays
// within its budget.

import { signal } from '@preact/signals';

export const goOpen = signal(false);
