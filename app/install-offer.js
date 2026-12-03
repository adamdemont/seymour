// Install Seymour (Getting started, December 3; app/Guide.jsx): where the browser offers to
// install Seymour itself (Chrome and Edge, on Android and computers), its offer is kept
// here so Getting started's Install button can make it. Safari and Firefox don't offer one;
// there, Show me how opens the help page. Listened for from the start, since the browser
// makes its offer once, early.

import { signal } from '@preact/signals';

/** The browser's install offer (a BeforeInstallPromptEvent), or null. */
export const installOffer = signal(/** @type {any} */ (null));
/** Installed while this page was open. */
export const justInstalled = signal(false);

if (typeof addEventListener !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installOffer.value = e; });
  addEventListener('appinstalled', () => { installOffer.value = null; justInstalled.value = true; });
}
