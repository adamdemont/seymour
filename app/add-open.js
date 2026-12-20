// Whether Add (Follow anything) is open, and from where: its own small module, so the sheet
// itself (app/Add.jsx, with every finder) loads only the first time it's opened.

import { signal } from '@preact/signals';

/** Open with the section it was opened from, if any; null when closed. Words or an address to find at once (Search's Follow), or only typed in with find: false. */
export const addOpen = signal(/** @type {null | { section?: string, text?: string, find?: boolean, mode?: 'starters' }} */ (null));
