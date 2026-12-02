// Send feedback's switch (app/FeedbackSheet.jsx, loaded the first time it opens): null when
// closed, or the screen it was opened from, to go in the details.

import { signal } from '@preact/signals';

export const feedbackOpen = signal(/** @type {null | { screen: string }} */ (null));

/** For a Send feedback link: opens the sheet, so the link's email is only the fallback. @param {string} screen */
export const openFeedback = (screen) => (/** @type {MouseEvent} */ e) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  feedbackOpen.value = { screen };
};
