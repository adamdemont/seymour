// On mobile data (0.2.3, 12.9; Settings, Sync and devices): where the browser can tell
// (Chrome on Android says so through navigator.connection; most others don't, and then
// it's taken as Wi-Fi), sync can wait for Wi-Fi. Sync now still syncs.

/** @typedef {{ type?: string, saveData?: boolean } | null | undefined} Connection */

/** Whether this connection is mobile data, or the device asks to save data. @param {Connection} c */
export const onMobileData = (c) => Boolean(c && (c.type === 'cellular' || c.saveData));

/** Whether an automatic sync waits: Settings says Wi-Fi only, and this is mobile data. @param {string | null | undefined} setting @param {Connection} c */
export const syncWaits = (setting, c) => setting === 'wifi' && onMobileData(c);
