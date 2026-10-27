import { LitElement, html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';
import { policy, rows as initial, BODY, report } from './common.js';
class SeyApp extends LitElement {
  static properties = { rows: { state: true }, q: { state: true } };
  constructor() { super(); this.rows = initial; this.q = ''; }
  createRenderRoot() { return this; } // light DOM, styled by the page's sheet
  firstUpdated() { this.querySelector('#body').innerHTML = policy.createHTML(BODY); }
  render() {
    const shown = this.rows.filter((r) => r.title.includes(this.q));
    return html`<main>
      <input id="q" .value=${this.q} @input=${(e) => { this.q = e.target.value; }} aria-label="Filter">
      <button id="all" @click=${() => { this.rows = this.rows.map((r) => ({ ...r, read: true })); }}>Mark all read</button>
      ${this.q ? html`<p id="note">Filtered</p>` : ''}
      <ul id="list">${repeat(shown, (r) => r.id, (r) => html`<li class=${r.read ? 'read' : 'unread'} style=${styleMap({ borderLeftColor: r.color })}>
        <span>${r.title}</span><button class="t" @click=${() => { this.rows = this.rows.map((x) => (x.id === r.id ? { ...x, read: !x.read } : x)); }}>Toggle</button></li>`)}</ul>
      <div id="body"></div></main>`;
  }
}
customElements.define('sey-app', SeyApp);
const t0 = performance.now(); const el = document.createElement('sey-app'); document.getElementById('app').append(el);
await el.updateComplete; report('lit', t0);
