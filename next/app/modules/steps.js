// A guide you can tap through: every step has its own button, questions get Yes and No, and a tick is one tap to take back. Not a module.
import { app, html, Icon, toast } from '../ui/base.js';
import { saveFrom } from '../core/query.js';


/** where: OpensScreen's own address and name. rows(did, step): what one press writes. */
export function Steps({ w, say, where, rows, undo, source, look }) {
  const s = app.store; const n = w.steps.filter((x) => ['done', 'now', 'later'].includes(x.state)); const never = w.steps.filter((x) => x.state === 'never');
  const press = (x, did) => { const l = rows(did, x); if (!l.length) return; saveFrom(s, { name: did === 'skip' ? 'Skipped a step' : 'Ticked a step' }, l); toast(did === 'skip' ? 'Skipped.' : did === 'over' ? 'Started over.' : 'Ticked.', { undo: true }); };
  const back = (x) => { if (!x.tick) return; saveFrom(s, { name: 'Took back a tick' }, undo(x)); toast('Back on the list.', { undo: true }); };
  return html`${n.length > 1 && !look && html`<div class="gsbar" role="img" aria-label=${`${w.done} of ${w.total} done`}><i style=${{ width: `${w.total ? (100 * w.done) / w.total : 0}%` }} /></div>`}
    <ol class="gs">${n.map((x, i) => { const now = x.state === 'now'; const done = x.state === 'done'; const ask = x.t.StepKind === 'Ask'; const d = say(x); const to = where(x.t.OpensScreen);
      return html`<li key=${x.key} class=${look ? '' : x.state}>${look || (done && !x.tick) || ask ? html`<span class="num" aria-hidden="true">${done ? html`<${Icon} name="check" size=${18} />` : i + 1}</span>` : html`<button type="button" class="num" aria-label=${done ? `Take back: ${x.t.StepText}` : `${i + 1}. Tick: ${x.t.StepText}`} title=${done ? 'Take it back' : 'Tick it'} onClick=${() => (done ? back(x) : press(x, 'yes'))}>${done ? html`<${Icon} name="check" size=${18} />` : i + 1}</button>`}
        <div><p class="q">${x.branch && !done && html`<span class="if">${x.branch}</span>`}${x.t.StepText}</p>
          ${done ? html`<small>${x.proof}.${ask && x.tick ? html` <button class="linkb" onClick=${() => back(x)}>Change it</button>` : ''}</small>` : html`${x.t.SettingPath && html`<span class="path">${x.t.SettingPath}</span>`}${d && html`<p class="d">${d}</p>`}${x.t.WarningText && html`<p class="care">${x.t.WarningText}</p>`}
          ${(now || x.t.PageURL) && html`<div class="go">${now && !look && (ask ? html`<button class="primary" onClick=${() => press(x, 'yes')}>Yes</button><button onClick=${() => press(x, 'no')}>No</button>` : html`<button class="primary" onClick=${() => press(x, 'yes')}><${Icon} name="check" size=${17} />Done</button>`)}${x.t.PageURL && html`<a class="btn" href=${x.t.PageURL} target="_blank" rel="noopener"><${Icon} name="external-link" size=${16} />Open the page</a>`}${to && html`<a class="btn" href=${`#${to.to}`}>${to.name}</a>`}${now && !look && html`<button onClick=${() => press(x, 'skip')}>Skip</button>`}</div>`}`}</div></li>`; })}</ol>
    ${never.length > 0 && html`<div class="gsno"><strong>Don't</strong>${never.map((x) => html`<p>${x.t.StepText}</p>`)}</div>`}
    <p class="gsend"><span>${source}</span>${!look && w.steps.some((x) => x.tick) && html`<button onClick=${() => press(null, 'over')}>Start over</button>`}</p>`;
}
