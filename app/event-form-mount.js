// The event form (app/EventForm.jsx) loads the first time it's opened, in Add for Events or
// on the page of an event you added, so it isn't in the first download.

import { useEffect, useState } from 'preact/hooks';

/** The form, once it's wanted and loaded; null until then. @param {boolean} wanted */
export function useEventForm(wanted) {
  const [Form, setForm] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (wanted && !Form) import('./EventForm.jsx').then((m) => setForm(() => m.EventForm)).catch((e) => console.warn('Event form:', e?.message ?? String(e)));
  }, [wanted]);
  return Form;
}
