// Two small parts a tool's answer can ask for: a file to save (file: { name, label, make }) and a screen that stays on (awake: true).
import { html, useState, useEffect, Icon, saveFile, toast } from './base.js';

/** The file is made only when the button is pressed. */
export function FileButton({ file }) { const [busy, setBusy] = useState(false); return html`<p><button type="button" disabled=${busy} onClick=${async () => { setBusy(true); try { if (await saveFile(file.name, await file.make())) toast(`Saved ${file.name}.`); } catch { toast('The file was not made. Nothing was lost.'); } setBusy(false); }}><${Icon} name="download" size=${16} />${file.label}</button></p>`; }

/** Keeps the screen on while this page is open. The browser lets go when the page is hidden, so it asks again when you come back. */
export function StayAwake() {
  const can = !!globalThis.navigator?.wakeLock; const [on, setOn] = useState(false); const [no, setNo] = useState(false);
  useEffect(() => {
    if (!on) return undefined; let lock = null; let gone = false; const hold = async () => { if (gone || document.visibilityState !== 'visible') return; try { const l = await navigator.wakeLock.request('screen'); if (gone) l.release(); else { lock = l; setNo(false); } } catch { setNo(true); setOn(false); } };
    hold(); document.addEventListener('visibilitychange', hold); return () => { gone = true; document.removeEventListener('visibilitychange', hold); lock?.release().catch(() => {}); };
  }, [on]);
  if (!can) return html`<p class="bnote">This browser can’t keep the screen on. The tablet’s own display settings can.</p>`;
  return html`<p><button type="button" aria-pressed=${on} onClick=${() => { setNo(false); setOn(!on); }}><${Icon} name="monitor" size=${16} />Keep the screen on</button> <small role="status">${on ? 'The screen stays on while this page is open.' : no ? 'The device said no. A low battery can do that.' : ''}</small></p>`;
}
