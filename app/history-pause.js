// Pausing history (0.19; Settings, Privacy, this device): while it's on, what you open isn't
// marked read, played, watched or seen by itself, and where you stopped in an article, an
// episode or a video isn't kept, so none of it counts in your stats either. Marking things
// yourself still works. The frame says it's paused, with Resume (app/Frame.jsx).

import { pref } from './prefs.js';

/** Whether what you open is remembered now. */
export const remembering = () => !pref('privacy.pauseHistory');
