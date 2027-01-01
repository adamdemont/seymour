// Your day on one page: core/day.js writes it, this draws it. It can be read, heard or printed. Making it asks nobody anything.
import { html, useState, useEffect, useMemo, app, Icon, A, Blur, Empty, isOn, isBlurred, link, modName } from './base.js';
import { plainDay, yourDay } from '../core/day.js';
import { locked } from './home.js';

const s = () => app.store;
const hide = (code) => !!code && code !== 'X' && (!isOn(code) || locked(code) || !!s().one('ModuleSettings', { ModuleCode: code })?.IsHiddenFromHome);
const shy = (x) => { if (!app.ui.privacy) return false; if (x.money) return true; if (!x.to) return false; const t = s().t(x.to[0]); return (t.meta.title ?? []).some((c) => isBlurred(t, c, x.to[1])); };
/** Only a voice that lives on this device. Some browsers offer voices that send every word to a server, and these words are private. */
const voices = () => (typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices().filter((v) => v.localService && /^en/i.test(v.lang)));
function Aloud({ text }) {
  const [voice, setVoice] = useState(() => voices()[0] ?? null); const [on, setOn] = useState(false);
  useEffect(() => { if (typeof speechSynthesis === 'undefined') return undefined; const look = () => setVoice(voices()[0] ?? null); speechSynthesis.addEventListener?.('voiceschanged', look); return () => { speechSynthesis.removeEventListener?.('voiceschanged', look); speechSynthesis.cancel(); }; }, []);
  if (!voice) return null; const press = () => { speechSynthesis.cancel(); if (on) { setOn(false); return; } const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.rate = 0.95; u.onend = () => setOn(false); u.onerror = () => setOn(false); speechSynthesis.speak(u); setOn(true); };
  return html`<button type="button" aria-pressed=${on} onClick=${press}><${Icon} name="volume-2" size=${17} />${on ? 'Stop' : 'Read it to me'}</button>`;
}
export function DayScreen() {
  const d = useMemo(() => yourDay(s(), { hide }), [s().rev, app.ver]); const covered = !!app.ui.privacy; const names = d.from.map(modName);
  const Part = (x) => (typeof x === 'string' ? x : html`<${Blur} on=${shy(x)}>${x.to ? html`<a href=${`#${link.row(...x.to)}`}>${x.text}</a>` : x.text}<//>`);
  return html`<article class="daysheet"><header><p>${d.title}</p><h1>Your day</h1></header>
    ${d.sections.length ? d.sections.map((x) => html`<section key=${x.name}><h2>${x.name}</h2>${x.lines.map((l) => html`<p>${l.map(Part)}</p>`)}</section>`) : html`<${Empty} icon="sun">Nothing to tell you yet. Add a bill, a birthday or a site you read, and it shows up here. <${A} to="home">Go home<//><//>`}
    ${d.sections.length > 0 && html`<p class="dayend">That is everything for today.</p>`}
    <footer><p>${names.length ? `Made on this device from ${names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`}. ` : ''}Making this page sent nothing to anyone.</p><div class="dayacts">${d.sections.length > 0 && html`<button type="button" onClick=${() => print()}><${Icon} name="printer" size=${17} />Print</button>${!covered && html`<${Aloud} text=${plainDay(d)} />`}`}<${A} to="home" cls="btn">Home<//></div></footer></article>`;
}
