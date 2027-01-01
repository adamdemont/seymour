// A screen whose code arrives in the moment between its first, empty drawing and the drawing's follow-up
// (the background fetch had asked for it) used to stay blank until you went elsewhere (January 1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { h, render, options } from 'preact';
import { register } from 'node:module';

// The build's '@core/' is this folder's neighbor.
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => next(s.startsWith('@core/') ? new URL(s.slice(6), ${JSON.stringify(new URL('../core/', import.meta.url).href)}).href : s, c);`)}`);
const { lazyScreen } = await import('./lazy.js');

/** Just enough of a page for Preact to draw into. */
class Node {
  constructor(/** @type {string} */ name) { this.localName = name; this.nodeType = name === '#text' ? 3 : 1; /** @type {Node[]} */ this.childNodes = []; /** @type {Node | null} */ this.parentNode = null; this.data = ''; this.style = {}; /** @type {{ name: string, value: string }[]} */ this.attributes = []; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get nextSibling() { const all = this.parentNode?.childNodes ?? []; return all[all.indexOf(this) + 1] ?? null; }
  get text() { /** @type {string} */ const t = this.data + this.childNodes.map((c) => c.text).join(''); return t; }
  insertBefore(/** @type {Node} */ child, /** @type {Node | null} */ before) { child.parentNode?.removeChild(child); const at = before ? this.childNodes.indexOf(before) : this.childNodes.length; this.childNodes.splice(at, 0, child); child.parentNode = this; return child; }
  removeChild(/** @type {Node} */ child) { this.childNodes = this.childNodes.filter((c) => c !== child); child.parentNode = null; }
  remove() { this.parentNode?.removeChild(this); }
  setAttribute() {}
  removeAttribute() {}
  addEventListener() {}
}

test('a screen whose code arrives before its first drawing has settled is still shown', async () => {
  const g = /** @type {any} */ (globalThis);
  g.document = { createElementNS: (/** @type {any} */ _, /** @type {string} */ n) => new Node(n), createTextNode: (/** @type {string} */ d) => Object.assign(new Node('#text'), { data: d }) };
  const o = /** @type {any} */ (options); const was = o.requestAnimationFrame;
  /** @type {(() => void)[]} */ const settled = [];
  o.requestAnimationFrame = (/** @type {() => void} */ fn) => settled.push(fn);
  try {
    /** @type {(c: any) => void} */ let arrive = () => {};
    const Screen = lazyScreen(() => new Promise((resolve) => { arrive = resolve; }));
    // A first place to show it asks for the code, as the background fetch does.
    render(h(Screen, null), /** @type {any} */ (new Node('div')));
    settled.splice(0).forEach((fn) => fn());
    const page = new Node('div');
    render(h(Screen, null), /** @type {any} */ (page));
    assert.equal(page.text, '');
    arrive(() => h('h1', null, 'Here'));
    await new Promise((r) => setTimeout(r, 5));
    settled.splice(0).forEach((fn) => fn());
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(page.text, 'Here');
  } finally { o.requestAnimationFrame = was; delete g.document; }
});
