// The rows of Settings, with the right control for each, shown on the Settings page and on the module they belong to.
import { html, app, Switch, setting, saveSetting, toast } from './base.js';
import { applyTheme } from './theme.js';

const s = () => app.store;

/** Kept by Seymour, or shown with their own control somewhere better: the Settings page, Theme, Reminders or the Trash. */
const ELSEWHERE = new Set(['simple', 'live-checked', 'text-size', 'density', 'font', 'letter-spacing', 'line-spacing', 'line-guide', 'motion', 'theme', 'privacy', 'quiet-from', 'quiet-until', 'reminders-a-day', 'trash-days', 'lock-after', 'popups', 'popups-day']);
const rowsOf = (code) => s().all('Settings').filter((r) => (r.ModuleCode ?? null) === code && !ELSEWHERE.has(r.SettingKey) && (r.Description !== r.SettingLabel || r.ChoicesText || r.DefaultValue !== null)).sort((a, b) => (a.SettingLabel < b.SettingLabel ? -1 : 1));
export const hasRows = (code = null) => rowsOf(code).length > 0;
const yes = (v) => /^(1|true|on|yes)$/i.test(v ?? '');
/** The choices kept in Settings, for one module or for the whole app. Each can go back to how it came. */
export function SettingRows({ code = null, title = 'Your choices' }) {
  const l = rowsOf(code); if (!l.length) return null;
  const put = (r, v) => { if (v === '' || v === null) return; if (r.DataType === 'Number' && !Number.isFinite(Number(v))) return toast('Use a number.'); saveSetting(r.SettingKey, v); if (r.SettingKey === 'privacy') app.ui.privacy = yes(v); applyTheme(); return undefined; }; const moved = l.filter((r) => r.DefaultValue !== null && r.DefaultValue !== r.SettingValue && r.IsUserOverridable);
  const input = (r) => { const picks = (r.ChoicesText ?? '').split('\n').map((x) => /^\s*(.+?)\s*=\s*(.+)$/.exec(x)).filter(Boolean).map((m) => ({ value: m[1], label: m[2] })); const off = !r.IsUserOverridable; const flip = r.DataType === 'Boolean' ? ['false', 'true'] : picks.length === 2 && picks.every((p) => /^(On|Off)$/.test(p.label)) ? [picks.find((p) => p.label === 'Off').value, picks.find((p) => p.label === 'On').value] : null;
    if (off) return html`<b>${picks.find((p) => p.value === r.SettingValue)?.label ?? r.SettingValue}</b>`; if (flip) return html`<${Switch} label=${r.SettingLabel} on=${r.SettingValue === flip[1] || (r.DataType === 'Boolean' && yes(r.SettingValue))} onChange=${(on) => put(r, flip[on ? 1 : 0])} />`; if (picks.length) return html`<select aria-label=${r.SettingLabel} value=${r.SettingValue} onChange=${(e) => put(r, e.target.value)}>${picks.map((p) => html`<option value=${p.value}>${p.label}</option>`)}</select>`;
    return html`<input aria-label=${r.SettingLabel} class="setv" type=${/^\d\d:\d\d$/.test(r.DefaultValue ?? r.SettingValue) ? 'time' : 'text'} inputmode=${r.DataType === 'Number' ? 'decimal' : undefined} value=${r.SettingValue} onChange=${(e) => put(r, e.target.value.trim())} />`; };
  return html`<section class="block"><div class="bhead">${title && html`<h2>${title}</h2>`}<span class="grow" />${moved.length > 1 && html`<button class="tiny" onClick=${() => { for (const r of moved) saveSetting(r.SettingKey, r.DefaultValue); app.ui.privacy = setting('privacy') === '1'; applyTheme(); toast('Back to how they came.'); }}>Reset all ${moved.length}</button>`}</div><ul class="rows">${l.map((r) => html`<li class="row setrow"><span class="rmain"><span class="rt">${r.SettingLabel}</span><span class="rs">${r.Description}${r.Scope === 'This device' ? ' This device only.' : ''}${r.IsUserOverridable ? '' : ' Fixed, to keep you safe.'}</span></span>${moved.includes(r) && html`<button class="tiny" aria-label=${`Reset ${r.SettingLabel}`} onClick=${() => { put(r, r.DefaultValue); toast(`${r.SettingLabel} is back to how it came.`); }}>Reset</button>`}${input(r)}</li>`)}</ul></section>`;
}
