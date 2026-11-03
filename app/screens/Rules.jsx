// Organize → Rules (0.5.11, 0.5.12, 0.5.13): the list, the editor with a live match
// count and preview, Apply to existing items, and the watch and mute lists as rules made
// simple.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { route, navigate } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { FIELDS, TEXT_OPS, NUMBER_OPS, isNumberField, parseRules, wordListRule } from '@core/rules.js';
import { saveRule, enableRule, trashRule, preview, applyToExisting } from '@core/rules-actions.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { CategoryPicker } from '../components/Filing.jsx';

/** @typedef {import('@core/rules.js').Condition} Condition */
/** @typedef {import('@core/rules.js').Actions} Actions */

/** @param {{ rule: any | null, rows: any[], onDone: () => void }} props */
function Editor({ rule, rows, onDone }) {
  const [name, setName] = useState(rule?.name ?? '');
  const [matchAll, setMatchAll] = useState(rule ? !!rule.matchAll : true);
  const [conditions, setConditions] = useState(/** @type {Condition[]} */ (rule?.conditions ?? [{ field: 'title', op: 'contains', value: '' }]));
  const [actions, setActions] = useState(/** @type {Actions} */ (rule?.actions ?? {}));
  const [hits, setHits] = useState(/** @type {any[] | null} */ (null));
  const tags = useQuery('tags.all');
  const draft = { key: rule?.key ?? 'draft', name, enabled: 1, matchAll: matchAll ? 1 : 0, conditions: conditions.filter((c) => c.value !== ''), actions };
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => { const h = draft.conditions.length ? await preview(draft, 500) : []; if (alive) setHits(h); }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [JSON.stringify(draft.conditions), matchAll]);
  const setC = (/** @type {number} */ i, /** @type {Partial<Condition>} */ patch) => setConditions(conditions.map((c, j) => (j === i ? { ...c, ...patch, ...(patch.field && isNumberField(patch.field) !== isNumberField(c.field) ? { op: isNumberField(patch.field) ? 'gt' : 'contains' } : {}) } : c)));
  async function save(/** @type {Event} */ e) {
    e.preventDefault();
    if (!name.trim() || !draft.conditions.length) return;
    await saveRule({ key: rule?.key ?? null, name, matchAll, conditions: draft.conditions, actions }, rows);
    notify(t('rules.saved', { name: name.trim() }), { kind: 'ok' });
    onDone();
  }
  return (
    <form class="rule sy-panel" onSubmit={save} aria-label={rule ? t('rules.edit') : t('rules.new')}>
      <label class="label" for="rule-name">{t('rules.name')}</label>
      <input id="rule-name" class="sy-input body rule__name" type="text" required value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      <div class="rule__when">
        <span class="label">{t('rules.when')}</span>
        <div class="sy-seg" role="radiogroup" aria-label={t('rules.when')}>
          <button type="button" role="radio" class="label" aria-checked={matchAll ? 'true' : 'false'} onClick={() => setMatchAll(true)}>{t('rules.all')}</button>
          <button type="button" role="radio" class="label" aria-checked={!matchAll ? 'true' : 'false'} onClick={() => setMatchAll(false)}>{t('rules.any')}</button>
        </div>
      </div>
      <ul class="rule__conditions">
        {conditions.map((c, i) => (
          <li key={i} class="rule__condition">
            <span class="sy-select"><select class="body" aria-label={t('rules.field')} value={c.field} onChange={(e) => setC(i, { field: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>{FIELDS.map((f) => <option key={f} value={f}>{t(`rules.field.${f}`)}</option>)}</select><Icon name="down" /></span>
            <span class="sy-select"><select class="body" aria-label={t('rules.op')} value={c.op} onChange={(e) => setC(i, { op: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>{(isNumberField(c.field) ? NUMBER_OPS : TEXT_OPS).map((o) => <option key={o} value={o}>{t(`rules.op.${o}`)}</option>)}</select><Icon name="down" /></span>
            <input class="sy-input body rule__value" type={/** @type {any} */ (c.field === 'eventDate' ? 'date' : c.field === 'length' ? 'number' : 'text')} aria-label={t('rules.value')} value={c.value} onInput={(e) => setC(i, { value: /** @type {HTMLInputElement} */ (e.currentTarget).value })} />
            <button type="button" class="sy-btn sy-btn--quiet sy-btn--icon" aria-label={t('rules.removeCondition')} disabled={conditions.length === 1} onClick={() => setConditions(conditions.filter((_, j) => j !== i))}><Icon name="close" /></button>
          </li>
        ))}
      </ul>
      <button type="button" class="sy-btn sy-btn--quiet label" onClick={() => setConditions([...conditions, { field: 'title', op: 'contains', value: '' }])}><Icon name="plus" />{t('rules.addCondition')}</button>
      <div class="rule__then">
        <span class="label">{t('rules.then')}</span>
        <div class="rule__actions">
          <label class="body rule__action"><span>{t('rules.action.category')}</span><CategoryPicker id="rule-category" value={actions.category ?? null} compact onChange={(k) => setActions({ ...actions, category: k })} /></label>
          <label class="body rule__action"><span>{t('rules.action.tag')}</span>
            <span class="sy-select"><select class="body" value={actions.tag ?? ''} onChange={(e) => setActions({ ...actions, tag: /** @type {HTMLSelectElement} */ (e.currentTarget).value || null })}><option value="">{t('rules.action.noTag')}</option>{/** @type {any[]} */ (tags.result.value ?? []).map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}</select><Icon name="down" /></span>
          </label>
          {/** @type {const} */ (['favorite', 'later', 'read']).map((k) => (
            <label key={k} class="sy-check body"><input type="checkbox" checked={!!actions[k]} onChange={(e) => setActions({ ...actions, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).checked })} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>{t(`rules.action.${k}`)}</label>
          ))}
          <label class="body rule__action"><span>{t('rules.action.mark')}</span>
            <span class="sy-select"><select class="body" value={actions.mark ?? ''} onChange={(e) => setActions({ ...actions, mark: /** @type {any} */ (/** @type {HTMLSelectElement} */ (e.currentTarget).value || null) })}><option value="">{t('rules.action.markNone')}</option><option value="Watched">{t('rules.action.markWatched')}</option><option value="Muted">{t('rules.action.markMuted')}</option></select><Icon name="down" /></span>
          </label>
        </div>
      </div>
      <div class="rule__preview" aria-live="polite">
        <span class="label">{hits === null ? t('rules.counting') : t('rules.matchCount', { n: hits.length })}</span>
        {hits && hits.length > 0 && <ul class="caption muted rule__hits">{hits.slice(0, 5).map((h) => <li key={h.key}>{h.name}</li>)}</ul>}
      </div>
      <div class="add__actions">
        <button class="sy-btn sy-btn--primary label" type="submit" disabled={!name.trim() || !draft.conditions.length}><Icon name="check" />{t('rules.save')}</button>
        {rule && <button class="sy-btn label" type="button" onClick={async () => { await applyToExisting(parseRules([{ ...rule, conditions: JSON.stringify(draft.conditions), actions: JSON.stringify(actions), matchAll: matchAll ? 1 : 0, enabled: 1 }])[0]); }}>{t('rules.applyExisting')}</button>}
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={onDone}>{t('rules.cancel')}</button>
      </div>
    </form>
  );
}

/** @param {{ mark: 'Watched' | 'Muted', rows: any[] }} props */
function WordList({ mark, rows }) {
  const [words, setWords] = useState('');
  async function add(/** @type {Event} */ e) {
    e.preventDefault();
    const list = words.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
    if (!list.length) return;
    const name = t(`rules.list.${mark}.name`, { words: list.join(', ') });
    const list_ = wordListRule(mark, list);
    await saveRule({ key: null, name, matchAll: false, conditions: list_.conditions, actions: list_.actions }, rows);
    setWords('');
    notify(t('rules.saved', { name }), { kind: 'ok' });
  }
  return (
    <form class="rule__list" onSubmit={add}>
      <label class="label" for={`list-${mark}`}>{t(`rules.list.${mark}`)}</label>
      <div class="add__row">
        <input id={`list-${mark}`} class="sy-input body add__input" type="text" placeholder={t('rules.list.placeholder')} value={words} onInput={(e) => setWords(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button class="sy-btn label" type="submit" disabled={!words.trim()}><Icon name="plus" />{t(`rules.list.${mark}.add`)}</button>
      </div>
      <p class="caption muted add__help">{t(`rules.list.${mark}.help`)}</p>
    </form>
  );
}

export function RulesPanel() {
  const q = useQuery('rules.all');
  const rows = /** @type {any[]} */ (q.result.value ?? []);
  const editingKey = route.value.params.key ?? null;
  const [adding, setAdding] = useState(false);
  const editing = editingKey ? parseRules(rows.filter((r) => r.key === editingKey).map((r) => ({ ...r, enabled: 1 })))[0] ?? null : null;
  const done = () => { setAdding(false); if (editingKey) navigate('/organize/rules'); };
  if (q.loading.value) return null;
  return (
    <>
      {(adding || editing) ? <Editor rule={editing} rows={rows} onDone={done} /> : (
        <>
          <div class="org__actions"><button class="sy-btn sy-btn--primary label" type="button" onClick={() => setAdding(true)}><Icon name="plus" />{t('rules.new')}</button></div>
          {rows.length === 0 ? <EmptyState icon="organize" title={t('rules.empty.title')} text={t('rules.empty.text')} /> : (
            <ul class="org__list" aria-label={t('organize.kind.rules')}>
              {rows.map((r) => (
                <li key={r.key} class="org__row">
                  <label class="sy-switch" title={t('rules.enabled')}><input type="checkbox" role="switch" checked={!!r.enabled} aria-label={t('rules.enabled')} onChange={(e) => enableRule(r.key, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} /><span /></label>
                  <a class="body org__name" href={`/organize/rules/${encodeURIComponent(r.key)}`}>{r.name}</a>
                  <span class="caption muted">{t('rules.summary', { n: JSON.parse(r.conditions).length })}</span>
                  <button class="sy-btn sy-btn--quiet sy-btn--icon org__delete" type="button" aria-label={t('organize.delete')} title={t('organize.delete')} onClick={() => trashRule(r.key, r.name)}><Icon name="trash" /></button>
                </li>
              ))}
            </ul>
          )}
          <section class="rule__lists" aria-label={t('rules.lists')}>
            <h2 class="section-title">{t('rules.lists')}</h2>
            <WordList mark="Watched" rows={rows} />
            <WordList mark="Muted" rows={rows} />
          </section>
        </>
      )}
    </>
  );
}
