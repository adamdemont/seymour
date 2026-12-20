// The design's tools (Adam, December 19): each new module's expert team named what it works out for
// the person — a sum, a checklist, a letter, a check against a public list. A tool shows only once its
// code does (the module's file in app/spec/own, its tools entry), as a button in the module's Tools row that opens a
// sheet: what the tool is for, what it works out from the module's rows, and the free help and data
// it draws on, each an official page that opens in a new tab (app/spec/sources.js, from the design's
// checked programs and data sources). Nothing is sent anywhere unless a tool says so on its sheet.
//
// The parts a tool is made of are here too, so every tool reads the same way (Jakob's law): Steps (a
// checklist, ticked as you go, kept on this device), Facts (what it worked out), Letter (words to copy
// or download, never sent for you), Links (pages to open) and Nothing (what to add first).

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { download } from '../reading.js';
import { PROGRAMS, DATA } from './sources.js';
import './tools.css';

/** @typedef {import('./manifest.js').SpecModule} SpecModule */
/** @typedef {readonly (readonly [string, string])[]} Choices */
/**
 * What a tool's code is given: the module's rows by tab, its dropdown lists, the module's id, and a
 * way to close the sheet (a tool that opens a form, say).
 * @typedef {{ all: { [tab: string]: any[] }, lists: Map<string, Choices>, sid: string, close: () => void }} ToolProps
 */
/**
 * A tool's code: its sheet (a component, so it may ask the library for other modules' rows), its
 * icon, and when its button shows (by default always: a tool that needs rows says what to add).
 * uses: the sources its sheet credits and links to, where they differ from the design's (a tool that
 * only links to a site doesn't credit its data).
 * @typedef {{ Sheet: (props: ToolProps) => import('preact').ComponentChildren, icon?: string, when?: (all: { [tab: string]: any[] }) => boolean, uses?: string[] }} ToolCode
 */

/** Ticks kept on this device, per checklist. @param {string} id */
const ticksKey = (id) => `seymour.steps.${id}`;
/** @param {string} id @returns {string[]} */
const readTicks = (id) => {
  try { return JSON.parse(localStorage.getItem(ticksKey(id)) ?? '[]'); } catch { return []; }
};

/**
 * The module's Tools row and the sheet a tool opens.
 * @param {{ M: SpecModule, tools: Record<string, ToolCode>, all: { [tab: string]: any[] }, lists: Map<string, Choices> }} props
 */
export function ToolStrip({ M, tools, all, lists }) {
  const [open, setOpen] = useState(/** @type {string | null} */ (null));
  const shown = M.tools.filter((x) => tools[x.id] && (tools[x.id].when?.(all) ?? true));
  if (!shown.length) return null;
  const tool = open ? M.tools.find((x) => x.id === open) : null;
  return (
    <section class="fr-spectools" aria-label={t('frame.spec.tools')}>
      <h2 class="fr-spectools__h">{t('frame.spec.tools')}</h2>
      <ul class="fr-spectools__list">
        {shown.map((x) => (
          <li key={x.id}>
            <button type="button" class="fr-btn fr-spectools__btn" aria-haspopup="dialog" title={t(`frame.${M.sid}.tool.${x.id}.about`)} onClick={() => setOpen(x.id)}>
              <Icon name={tools[x.id].icon ?? 'wrench'} />{t(`frame.${M.sid}.tool.${x.id}`)}
            </button>
          </li>
        ))}
      </ul>
      {tool && <ToolSheet M={M} tool={tool} code={tools[tool.id]} all={all} lists={lists} onClose={() => setOpen(null)} />}
    </section>
  );
}

/**
 * @param {{ M: SpecModule, tool: SpecModule['tools'][number], code: ToolCode, all: { [tab: string]: any[] }, lists: Map<string, Choices>, onClose: () => void }} props
 */
function ToolSheet({ M, tool, code, all, lists, onClose }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => { if (d?.open) d.close(); };
  }, []);
  const id = `fr-tool-${M.sid}-${tool.id}`;
  const { Sheet } = code;
  return (
    <dialog ref={ref} class="fr-sheet fr-toolsheet" aria-labelledby={`${id}-title`} onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id={`${id}-title`}>{t(`frame.${M.sid}.tool.${tool.id}`)}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p class="fr-hint">{t(`frame.${M.sid}.tool.${tool.id}.about`)}</p>
        <Sheet all={all} lists={lists} sid={M.sid} close={onClose} />
        <Sources ids={code.uses ?? tool.uses} />
      </div>
    </dialog>
  );
}

/**
 * The free help and the data a tool or module draws on: programs as links to open, data as its
 * credit, where its license asks for one. Ids that aren't sources (another module) are skipped.
 * @param {{ ids: readonly string[], heading?: string }} props
 */
export function Sources({ ids, heading }) {
  const help = [...new Set(ids)].filter((x) => PROGRAMS[x]);
  const data = [...new Set(ids)].filter((x) => DATA[x]);
  if (!help.length && !data.length) return null;
  return (
    <div class="fr-toolsources">
      {help.length > 0 && <Links heading={heading ?? t('frame.spec.freeHelp')} items={help.map((x) => ({ href: PROGRAMS[x].url, text: PROGRAMS[x].name, note: PROGRAMS[x].why }))} />}
      {data.length > 0 && (
        <p class="fr-hint fr-toolsources__data">
          {t('frame.spec.dataFrom', { list: data.map((x) => `${DATA[x].name} (${DATA[x].by}; ${DATA[x].license})`).join('; ') })}
          {data.filter((x) => DATA[x].credit).map((x) => <span key={x} class="fr-toolsources__credit"> {DATA[x].credit}</span>)}
        </p>
      )}
    </div>
  );
}

/**
 * Pages to open, each in a new tab.
 * @param {{ heading?: string, items: { href: string, text: string, note?: string }[] }} props
 */
export function Links({ heading, items }) {
  const ok = items.filter((x) => /^https:\/\//.test(x.href));
  if (!ok.length) return null;
  return (
    <div class="fr-toollinks">
      {heading && <h3 class="fr-toolsheet__h">{heading}</h3>}
      <ul class="fr-toollinks__list">
        {ok.map((x) => (
          <li key={x.href + x.text}>
            <a href={x.href} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{x.text}</a>
            {x.note && <span class="fr-hint"> {x.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A checklist, ticked as you go and kept on this device (each list by its id), with a link where a
 * step has its own page.
 * @param {{ id: string, heading?: string, items: { id: string, text: string, href?: string, link?: string, note?: string }[] }} props
 */
export function Steps({ id, heading, items }) {
  const [done, setDone] = useState(() => new Set(readTicks(id)));
  const flip = (/** @type {string} */ x) => {
    const next = new Set(done);
    if (next.has(x)) next.delete(x); else next.add(x);
    setDone(next);
    try { localStorage.setItem(ticksKey(id), JSON.stringify([...next])); } catch { /* private mode: ticks last as long as the sheet */ }
  };
  const left = items.filter((x) => !done.has(x.id)).length;
  return (
    <div class="fr-toolsteps">
      {heading && <h3 class="fr-toolsheet__h">{heading}</h3>}
      <p class="fr-hint" role="status">{t('frame.spec.stepsLeft', { n: left, of: items.length })}</p>
      <ol class="fr-toolsteps__list">
        {items.map((x) => (
          <li key={x.id} class={done.has(x.id) ? 'fr-toolsteps__done' : ''}>
            <label class="fr-check">
              <input type="checkbox" checked={done.has(x.id)} onChange={() => flip(x.id)} />
              <span>{x.text}</span>
            </label>
            {x.note && <span class="fr-hint fr-toolsteps__note">{x.note}</span>}
            {x.href && /^https:\/\//.test(x.href) && <a class="fr-toolsteps__link" href={x.href} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{x.link ?? t('frame.spec.openPage')}</a>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * What a tool worked out: label and value, a line each (a value can be bad, to stand out).
 * @param {{ heading?: string, rows: (readonly [string, string | number] | readonly [string, string | number, 'bad' | 'good'] | null | false)[] }} props
 */
export function Facts({ heading, rows }) {
  const ok = /** @type {(readonly [string, string | number, string?])[]} */ (rows.filter(Boolean));
  if (!ok.length) return null;
  return (
    <div class="fr-toolfacts">
      {heading && <h3 class="fr-toolsheet__h">{heading}</h3>}
      <dl class="fr-toolfacts__list">
        {ok.map(([k, v, tone]) => (
          <div key={k} class={tone ? `fr-toolfacts__${tone}` : ''}><dt>{k}</dt><dd class="fr-num">{v}</dd></div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Words to send yourself (a letter, a message, a page for a sitter): shown to read and change, with
 * Copy and Download. Seymour never sends it.
 * @param {{ name: string, text: string, label?: string }} props
 */
export function Letter({ name, text, label }) {
  const [value, setValue] = useState(text);
  useEffect(() => setValue(text), [text]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); say(t('frame.spec.copied')); } catch { say(t('frame.spec.copyFailed')); }
  };
  return (
    <div class="fr-toolletter">
      <label class="fr-label" for={`fr-letter-${name}`}>{label ?? t('frame.spec.letter')}</label>
      <textarea id={`fr-letter-${name}`} class="fr-input fr-toolletter__text" rows={12} value={value} onInput={(e) => setValue(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} />
      <p class="fr-toolletter__actions">
        <button type="button" class="fr-btn" onClick={copy}><Icon name="copy" />{t('frame.spec.copy')}</button>
        <button type="button" class="fr-btn" onClick={() => download(`${name}.txt`, value, 'text/plain')}><Icon name="download" />{t('frame.spec.download')}</button>
      </p>
    </div>
  );
}

/** What to add before a tool has anything to work out. @param {{ text: string }} props */
export function Nothing({ text }) {
  return <p class="fr-hint fr-toolnothing" role="status">{text}</p>;
}

/**
 * The module's free help (the design's "see more"), under its tabs.
 * @param {{ M: SpecModule }} props
 */
export function FreeHelp({ M }) {
  const ids = M.see.filter((x) => PROGRAMS[x]);
  if (!ids.length) return null;
  return (
    <section class="fr-freehelp" aria-labelledby={`fr-freehelp-${M.sid}`}>
      <h2 class="fr-spectools__h" id={`fr-freehelp-${M.sid}`}>{t('frame.spec.freeHelp')}</h2>
      <ul class="fr-freehelp__list">
        {ids.map((x) => (
          <li key={x} class="fr-freehelp__item">
            <a href={PROGRAMS[x].url} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{PROGRAMS[x].name}</a>
            {PROGRAMS[x].why && <span class="fr-hint">{PROGRAMS[x].why}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One of the design's programs as a link (an official page, checked when the design was made). The
 * generator fails on a name that isn't one, so a tool can't link to an address nobody checked.
 * @param {string} id @returns {{ href: string, text: string, note?: string }}
 */
export const help = (id) => ({ href: PROGRAMS[id]?.url ?? '', text: PROGRAMS[id]?.name ?? id, note: PROGRAMS[id]?.why });

/** One of the design's data sources whose page a person can use (a guide, a search), as a link. @param {string} id */
export const source = (id) => ({ href: DATA[id]?.url ?? '', text: DATA[id]?.name ?? id });

/** Money as dollars, whole when it's whole. @param {number} n */
export const usd = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: Number.isInteger(n) ? 0 : 2 });
/** Today as YYYY-MM-DD, on this device's clock. */
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** A date in words: December 19, 2026. @param {string} d YYYY-MM-DD */
export const longDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
