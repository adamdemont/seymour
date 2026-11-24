// The pop-out player's state (0.20; app/popout.jsx), kept apart so the player bar can show
// its button without the window's code, which loads when it's first pressed.

import { signal } from '@preact/signals';

/** The pop-out's window while it's open. */
export const poppedOut = signal(/** @type {Window | null} */ (null));

/** Whether this browser can pop the player out. */
export const canPopOut = () => typeof (/** @type {any} */ (globalThis).documentPictureInPicture)?.requestWindow === 'function';
