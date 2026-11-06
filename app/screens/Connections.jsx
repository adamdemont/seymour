// Settings → Connections (docs/screens.md, "Settings"; 0.11): every outside service in
// use, the core's and those of the modules that are on, each with what it's for, its
// switch, whether Seymour's server has paused it (0.11.3), your own key where it takes
// one (0.11.2), and Test. Loaded when the section first opens.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { definition } from '@core/settings.js';
import { loadPart } from '@core/modules.js';
import { connections, pausedNow, switchedOn, ownKeys, saveOwnKey, removeOwnKey, masked, loadOwnKeys } from '@core/services.js';
import { relayInfo, refreshRelayConfig } from '@core/relay-config.js';
import { timeOfDay } from '@core/time.js';
import { ask } from '@core/dialog.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';
import { SettingRow } from './Settings.jsx';

/** @typedef {import('@core/modules.js').ConnectionPlug} ConnectionPlug */
/** @typedef {import('@core/modules.js').ConnectionResult} ConnectionResult */

/** Your own key: shown masked, with Replace and Remove; or a form to add one. @param {{ c: ConnectionPlug, onSaved: () => void, open: boolean }} props */
function OwnKey({ c, onSaved, open: startOpen }) {
  const have = ownKeys.value[c.id];
  const [open, setOpen] = useState(/** @type {boolean} */ (startOpen && !have));
  const [key, setKey] = useState('');
  const [secret, setSecret] = useState('');
  const id = `ownkey-${c.id}`;
  const needsSecret = !!c.ownKey?.secret;
  const ready = key.trim().length >= 8 && (!needsSecret || secret.trim().length >= 8);
  async function save(/** @type {Event} */ e) {
    e.preventDefault();
    if (!ready) return;
    await saveOwnKey(c.id, { key, secret: needsSecret ? secret : undefined });
    setKey(''); setSecret(''); setOpen(false);
    notify(t('connections.key.saved', { service: c.name() }), { kind: 'ok' });
    onSaved();
  }
  async function remove() {
    if (!(await ask({ title: t('connections.key.remove'), text: t('connections.key.removeConfirm', { service: c.name() }), yes: t('connections.key.remove'), danger: true }))) return;
    await removeOwnKey(c.id);
    notify(t('connections.key.removed', { service: c.name() }), { kind: 'ok' });
  }
  const shown = have && !open ? 'have' : open ? 'form' : 'none';
  return (
    <div class="connection__key">
      <h3 class="label" id={`${id}-title`}>{t('connections.key.title')}</h3>
      {shown === 'have' && have && (
        <>
          <p class="body"><span class="sy-num connection__masked" aria-label={t('connections.key.endsWith', { last: have.last })}>{masked(have.last)}</span></p>
          <p class="caption muted">{t('connections.key.lifts', { service: c.name() })}</p>
          <div class="add__actions">
            <button class="sy-btn label" type="button" onClick={() => setOpen(true)}>{t('connections.key.replace')}</button>
            <button class="sy-btn sy-btn--quiet label" type="button" onClick={remove}><Icon name="trash" />{t('connections.key.remove')}</button>
          </div>
        </>
      )}
      {shown === 'form' && (
        <form class="data__passphrase" onSubmit={save} aria-labelledby={`${id}-title`}>
          <label class="sy-field" for={`${id}-key`}><span class="label">{t('connections.key.key')}</span>
            <input id={`${id}-key`} class="sy-input body" type="password" autocomplete="off" spellcheck={false} value={key} onInput={(e) => setKey(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
          {needsSecret && <label class="sy-field" for={`${id}-secret`}><span class="label">{t('connections.key.secret')}</span>
            <input id={`${id}-secret`} class="sy-input body" type="password" autocomplete="off" spellcheck={false} value={secret} onInput={(e) => setSecret(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>}
          <p class="caption muted">{t('connections.key.kept')} <a href={c.ownKey?.where} target="_blank" rel="noopener noreferrer">{t('connections.key.where', { service: c.name() })}</a></p>
          <div class="add__actions">
            <button class="sy-btn sy-btn--primary label" type="submit" disabled={!ready}><Icon name="check" />{t('connections.key.save')}</button>
            <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => { setOpen(false); setKey(''); setSecret(''); }}>{t('connections.key.cancel')}</button>
          </div>
        </form>
      )}
      {shown === 'none' && (
        <>
          <p class="caption muted">{t('connections.key.none', { service: c.name() })}</p>
          <div class="add__actions"><button class="sy-btn label" type="button" onClick={() => setOpen(true)}><Icon name="plus" />{t('connections.key.add')}</button></div>
        </>
      )}
    </div>
  );
}

/** What a Test found, in words. @param {ConnectionResult} r @param {string} name */
const resultWords = (r, name) => t(`connections.result.${r.code}`, { service: name, ms: r.ms });

/** One service. @param {{ c: ConnectionPlug, focus: boolean }} props */
function Card({ c, focus }) {
  const [result, setResult] = useState(/** @type {ConnectionResult | null} */ (null));
  const [testing, setTesting] = useState(false);
  const def = c.setting ? definition(c.setting) : null;
  const p = pausedNow(c.id);
  const on = switchedOn(c.id);
  const own = !!ownKeys.value[c.id];
  const ready = !c.keyed || own || Boolean(relayInfo.value?.[c.id]?.ready);
  async function test() {
    setTesting(true);
    setResult(null);
    try {
      await refreshRelayConfig();
      const run = await loadPart(c.test);
      setResult(run ? await run() : { code: 'failed', ms: 0 });
    } finally { setTesting(false); }
  }
  const status = c.soon ? c.soon()
    : !on ? t('connections.status.off')
    : p && !(p.state === 'limit' && own) ? t('connections.status.paused', { why: t(`connection.why.${p.state}`), until: p.until ? t('connections.status.until', { time: timeOfDay(p.until) }) : '' })
    : !ready ? t('connections.status.notSetUp')
    : own ? t('connections.status.ownKey') : t('connections.status.on');
  const state = c.soon ? 'soon' : !on ? 'off' : p && !(p.state === 'limit' && own) ? 'paused' : !ready ? 'notSetUp' : 'on';
  return (
    <section class="sy-panel connection" id={`connection-${c.id}`} data-service={c.id} data-state={state} aria-labelledby={`connection-${c.id}-name`} tabIndex={focus ? -1 : undefined}>
      <div class="connection__head">
        <h2 class="section-title connection__name" id={`connection-${c.id}-name`}>{c.name()}</h2>
        <span class={`caption connection__status connection__status--${state}`} role="status">{state === 'paused' || state === 'notSetUp' ? <Icon name="warn" /> : null}{status}</span>
      </div>
      <p class="caption muted">{c.about()}</p>
      {def && <div class="settings__group connection__switch"><SettingRow def={def} section="connections" /></div>}
      {c.ownKey && <OwnKey c={c} open={focus} onSaved={test} />}
      {c.test && (
        <div class="add__actions connection__test">
          <button class="sy-btn label" type="button" disabled={testing} aria-describedby={`connection-${c.id}-result`} onClick={test}><Icon name="refresh" />{testing ? t('connections.testing') : t('connections.test')}</button>
          <span class={`caption connection__result${result && result.code !== 'ok' ? ' connection__result--bad' : ''}`} id={`connection-${c.id}-result`} role="status">{result ? resultWords(result, c.name()) : ''}</span>
        </div>
      )}
    </section>
  );
}

export default function ConnectionsPanel() {
  // #youtube (Add your own key, Edit the key, Open Connections in Logs) opens at that service.
  const [focus] = useState(() => (typeof location !== 'undefined' ? location.hash.slice(1) : ''));
  useEffect(() => { loadOwnKeys(); refreshRelayConfig(); }, []);
  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(`connection-${focus}`);
    el?.scrollIntoView({ block: 'start' });
    el?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <div class="connections">
      {connections().map((c) => <Card key={c.id} c={c} focus={focus === c.id} />)}
    </div>
  );
}
