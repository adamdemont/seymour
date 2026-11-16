// A task's page (/tasks/:key; modules/projects-tasks.md, A task, 5.1; prototype round 2's
// task sheet; R8 step 1): its title, Complete, Favorite; status (with what it's waiting
// on), due (with or without a time), start, someday, priority, estimate, project, tags;
// Blocked by and what it blocks; a checklist of subtasks; notes and web addresses; where it
// came from; its history; Delete with Undo. Each change saves as you make it.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { between } from '@db/v2/position.js';
import { library, useQuery } from '../library.js';
import { route, href, navigate } from '../router.js';
import { Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { days, dayStart, dayValue, timeValue, dueWords, minutesWords, toggleDone, isDone, taskPath, snoozeChanges, PRIORITIES, STATUSES } from '../tasks.js';
import { RepeatRow, RemindersRow } from '../TaskRepeat.jsx';
import { clockOf } from '../AddTask.jsx';

const ESTIMATES = [0, 5, 15, 30, 60, 120];
const parse = (/** @type {string | null} */ v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

/** One labeled row of the page. @param {{ label: string, id?: string, children: any }} props */
function Row({ label, id, children }) {
  return (
    <div class="fr-setrow fr-task-field">
      <span class="fr-setrow__text"><span class="fr-setrow__label" id={id}>{label}</span></span>
      <span class="fr-task-field__value">{children}</span>
    </div>
  );
}

/** The checklist: subtasks to tick, add and remove. @param {{ x: any }} props */
function Checklist({ x }) {
  const subs = /** @type {any[]} */ (useQuery('tasks.subtasks', { key: x.key }).result.value ?? []);
  const [title, setTitle] = useState('');
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const last = subs.length ? subs[subs.length - 1].position : null;
    await library.change(store.addTask({ title: title.trim(), parentKey: x.key, position: between(last || null, null), projectKey: x.projectKey ?? null, now: Date.now() }).changes);
    setTitle('');
  };
  return (
    <section aria-labelledby="fr-task-checklist">
      <h2 class="fr-label" id="fr-task-checklist">{t('frame.tasks.checklist')}{subs.length ? <span class="fr-muted fr-num">{` ${subs.filter(isDone).length}/${subs.length}`}</span> : null}</h2>
      <ul class="fr-task-subs">
        {subs.map((s) => (
          <li key={s.key} class={isDone(s) ? 'is-done' : ''}>
            <label class="fr-task-sub">
              <input type="checkbox" checked={isDone(s)} onChange={() => library.change(store.taskStatus(s.key, isDone(s) ? 'Open' : 'Done', Date.now(), null, s.status))} />
              <span>{s.title}</span>
            </label>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.tasks.removeSub', { title: s.title })}
              onClick={() => library.change(store.trash('Tasks', s.key, Date.now()))}><Icon name="close" /></button>
          </li>
        ))}
      </ul>
      <form class="fr-addform" onSubmit={add}>
        <input class="fr-input" type="text" value={title} placeholder={t('frame.tasks.addSubPlaceholder')} aria-label={t('frame.tasks.addSub')} onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn" disabled={!title.trim()}>{t('frame.tasks.add')}</button>
      </form>
    </section>
  );
}

/** Blocked by, and what this one blocks. @param {{ x: any }} props */
function Blockers({ x }) {
  const rows = /** @type {any[]} */ (useQuery('tasks.blockers', { key: x.key }).result.value ?? []);
  const pick = /** @type {any[]} */ (useQuery('tasks.pick', { key: x.key }).result.value ?? []);
  const by = rows.filter((r) => r.way === 'by');
  const of = rows.filter((r) => r.way === 'of');
  const choices = pick.filter((p) => !by.some((b) => b.key === p.key) && !of.some((o) => o.key === p.key));
  return (
    <Row label={t('frame.tasks.blockedBy')} id="fr-task-blocked">
      {by.map((b) => (
        <span key={b.key} class={`fr-chip ${isDone(b) ? 'is-done' : ''}`}>
          <a class="fr-link fr-plain" href={href(taskPath(b.key))}>{b.title}</a>
          <button type="button" class="fr-iconbtn" aria-label={t('frame.tasks.unblock', { title: b.title })} onClick={() => library.change(store.blockTask(x.key, b.key, false, Date.now()))}><Icon name="close" /></button>
        </span>
      ))}
      {choices.length > 0 && (
        <select class="fr-select" value="" aria-labelledby="fr-task-blocked" onChange={(e) => { const k = /** @type {HTMLSelectElement} */ (e.currentTarget).value; if (k) library.change(store.blockTask(x.key, k, true, Date.now())); }}>
          <option value="">{t('frame.tasks.addBlocker')}</option>
          {choices.map((c) => <option key={c.key} value={c.key}>{c.title}</option>)}
        </select>
      )}
      {of.length > 0 && <span class="fr-hint">{t('frame.tasks.blocks', { titles: of.map((o) => o.title).join(', ') })}</span>}
    </Row>
  );
}

/** Its tags, typed as names: new names become tags. @param {{ x: any }} props */
function Tags({ x }) {
  const mine = /** @type {any[]} */ (useQuery('tasks.tagsOf', { key: x.key }).result.value ?? []);
  const all = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const [text, setText] = useState('');
  useEffect(() => { setText(mine.map((g) => g.name).join(', ')); }, [x.key, mine.map((g) => g.key).join()]);
  const save = async () => {
    const names = [...new Set(text.split(',').map((n) => n.trim().replace(/^#/, '')).filter(Boolean))];
    const now = Date.now();
    /** @type {any[]} */ const changes = [];
    const want = new Set();
    for (const name of names) {
      let tag = all.find((g) => g.name.toLowerCase() === name.toLowerCase());
      if (!tag) { const made = store.addTag({ name, now }); changes.push(...made.changes); tag = { key: made.key }; }
      want.add(tag.key);
      if (!mine.some((g) => g.key === tag.key)) changes.push(...store.tagTask(x.key, tag.key, true, now));
    }
    for (const g of mine) if (!want.has(g.key)) changes.push(...store.tagTask(x.key, g.key, false, now));
    if (changes.length) await library.change(changes);
  };
  return (
    <Row label={t('frame.tasks.col.tags')} id="fr-task-tags">
      <input class="fr-input" type="text" value={text} placeholder={t('frame.tasks.tagsPlaceholder')} aria-labelledby="fr-task-tags"
        onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
    </Row>
  );
}

export function TaskScreen() {
  const key = route.value.params.id;
  const at = days();
  const x = /** @type {any} */ (useQuery('tasks.item', { key }).result.value);
  const events = /** @type {any[]} */ (useQuery('tasks.events', { key }).result.value ?? []);
  const projects = /** @type {any[]} */ (useQuery('tasks.projects').result.value ?? []);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [waiting, setWaiting] = useState('');
  const [link, setLink] = useState('');
  useEffect(() => { if (x) { setTitle(x.title); setNotes(x.notes ?? ''); setWaiting(x.waitingOn ?? ''); } }, [x?.key, x?.title, x?.notes, x?.waitingOn]);

  if (x === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (x === null || x.trashedAt) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.tasks.gone')}</h1>
        <Empty title={t('frame.tasks.gone')}><a class="fr-btn" href={href('/tasks')}>{t('frame.section.tasks')}</a></Empty>
      </div>
    );
  }
  const edit = (/** @type {any} */ v) => library.change(store.editTask(x.key, v, Date.now()));
  const links = /** @type {{ title?: string, url: string }[]} */ (parse(x.webLinks) ?? []);
  const setDue = (/** @type {string} */ day, /** @type {string} */ time) => {
    const start = day ? dayStart(day) : null;
    if (start == null) return edit({ dueAt: null, dueHasTime: false });
    if (!time) return edit({ dueAt: start, dueHasTime: false, someday: false });
    const [h, m] = time.split(':').map(Number);
    return edit({ dueAt: start + (h * 60 + m) * 60_000, dueHasTime: true, someday: false });
  };
  const remove = async () => {
    const subs = /** @type {any[]} */ (await library.query('tasks.subtasks', { key: x.key })).map((s) => s.key);
    await library.change(store.trash('Tasks', x.key, Date.now(), { Tasks: subs }));
    say(t('frame.tasks.deleted', { title: x.title }), () => restoreRow('Tasks', x.key));
    navigate(x.parentKey ? taskPath(x.parentKey) : '/tasks');
  };
  // Convert to project (4.5): a project of its name, its checklist its tasks; the task itself goes.
  const convert = async () => {
    const now = Date.now();
    const subs = /** @type {any[]} */ (await library.query('tasks.subtasks', { key: x.key }));
    const made = store.addProject({ name: x.title, notes: x.notes ?? null, dueAt: x.dueAt ?? null, now });
    await library.change([...made.changes, ...subs.flatMap((s) => store.editTask(s.key, { parentKey: null, projectKey: made.key }, now)), ...store.trash('Tasks', x.key, now)]);
    say(t('frame.tasks.converted', { title: x.title }));
    navigate(`/projects/${encodeURIComponent(made.key)}`);
  };
  const late = !isDone(x) && x.dueAt != null && x.dueAt < at.today;
  // A project no longer offered (done or archived) still shows as this task's.
  const gone = Boolean(x.projectKey) && !projects.some((p) => p.key === x.projectKey);
  return (
    <article class="fr-screen fr-task-page" aria-labelledby="fr-title">
      {x.parentKey && <p class="fr-hint"><a class="fr-link" href={href(taskPath(x.parentKey))}><Icon name="back" />{t('frame.tasks.partOf', { title: x.parentTitle })}</a></p>}
      <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{x.title}</h1>
      <input class="fr-task-page__title" value={title} aria-label={t('frame.tasks.title')}
        onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)}
        onBlur={() => { if (title.trim() && title.trim() !== x.title) edit({ title }); else setTitle(x.title); }}
        onKeyDown={(e) => { if (e.key === 'Enter') /** @type {HTMLInputElement} */ (e.currentTarget).blur(); if (e.key === 'Escape') setTitle(x.title); }} />
      <p class="fr-reader__byline">
        {dueWords(x, at) ? <span class={late ? 'fr-warn-text' : ''}>{dueWords(x, at)}</span> : null}
        {x.project ? <span>{x.project}</span> : null}
        {x.blocked ? <span class="fr-badge">{t('frame.tasks.blocked')}</span> : null}
        <span class="fr-muted">{t('frame.tasks.madeWhen', { when: when(x.createdAt) })}</span>
      </p>
      <div class="fr-toolbar">
        <button type="button" class={`fr-btn ${isDone(x) ? '' : 'fr-btn--primary'}`} aria-pressed={isDone(x)} onClick={() => toggleDone(x)}>
          <Icon name="check" />{isDone(x) ? t('frame.tasks.completedButton') : t('frame.tasks.completeButton')}
        </button>
        <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={Boolean(x.favorite)} onClick={() => library.change(store.favoriteTask(x.key, !x.favorite, Date.now()))}>
          <Icon name="saved" />{t('frame.reader.favorite')}
        </button>
        {Boolean(x.subs) && !x.parentKey && <button type="button" class="fr-btn fr-btn--quiet" onClick={convert}>{t('frame.tasks.convert')}</button>}
        <button type="button" class="fr-btn fr-btn--quiet fr-btn--dangerText" onClick={remove}><Icon name="trash" />{t('frame.tasks.delete')}</button>
      </div>
      <section class="fr-setcard" aria-label={t('frame.tasks.details')}>
        <Row label={t('frame.tasks.col.status')} id="fr-task-status">
          <select class="fr-select" value={x.status} aria-labelledby="fr-task-status"
            onChange={(e) => library.change(store.taskStatus(x.key, /** @type {HTMLSelectElement} */ (e.currentTarget).value, Date.now(), waiting || null, x.status))}>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`frame.tasks.status.${s}`)}</option>)}
          </select>
          {x.status === 'Waiting' && (
            <input class="fr-input" type="text" value={waiting} placeholder={t('frame.tasks.waitingPlaceholder')} aria-label={t('frame.tasks.waitingLabel')}
              onInput={(e) => setWaiting(/** @type {HTMLInputElement} */ (e.currentTarget).value)}
              onBlur={() => { if (waiting !== (x.waitingOn ?? '')) library.change(store.taskStatus(x.key, 'Waiting', Date.now(), waiting || null, 'Waiting')); }} />
          )}
        </Row>
        <Row label={t('frame.tasks.col.due')} id="fr-task-due">
          <input class="fr-input" type="date" value={dayValue(x.dueAt)} aria-labelledby="fr-task-due" onChange={(e) => setDue(/** @type {HTMLInputElement} */ (e.currentTarget).value, x.dueHasTime ? timeValue(x.dueAt) : '')} />
          <input class="fr-input" type="time" value={x.dueHasTime ? timeValue(x.dueAt) : ''} aria-label={t('frame.tasks.dueTime')} disabled={x.dueAt == null}
            onChange={(e) => setDue(dayValue(x.dueAt), /** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          <label class="fr-task-inline"><input type="checkbox" checked={Boolean(x.someday)} onChange={(e) => edit((/** @type {HTMLInputElement} */ (e.currentTarget)).checked ? { someday: true, dueAt: null, dueHasTime: false } : { someday: false })} />{t('frame.tasks.someday')}</label>
        </Row>
        {x.dueAt != null && !isDone(x) && (
          <Row label={t('frame.tasks.snooze')} id="fr-task-snooze">
            <select class="fr-select" value="" aria-labelledby="fr-task-snooze" onChange={(e) => {
              const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
              if (!v) return;
              const keep = x.dueHasTime ? x.dueAt - (dayStart(dayValue(x.dueAt)) ?? x.dueAt) : 0;
              const to = v === 'hour' ? Math.max(Date.now(), x.dueAt) + 3600_000 : (v === 'tomorrow' ? at.tomorrow : at.today + 7 * 86_400_000) + keep;
              library.change(snoozeChanges(x, to));
            }}>
              <option value="">{t('frame.tasks.snoozeTo')}</option>
              {Boolean(x.dueHasTime) && <option value="hour">{t('frame.tasks.snoozeHour')}</option>}
              <option value="tomorrow">{t('frame.tasks.due.tomorrow')}</option>
              <option value="week">{t('frame.tasks.snoozeWeek')}</option>
            </select>
            {x.snoozedFrom != null && <span class="fr-hint">{t('frame.tasks.firstDue', { when: dueWords({ dueAt: x.snoozedFrom, dueHasTime: x.dueHasTime }, at) })}</span>}
          </Row>
        )}
        <RepeatRow x={x} />
        <RemindersRow x={x} />
        <Row label={t('frame.tasks.col.start')} id="fr-task-start">
          <input class="fr-input" type="date" value={dayValue(x.startAt)} aria-labelledby="fr-task-start" onChange={(e) => { const v = /** @type {HTMLInputElement} */ (e.currentTarget).value; edit({ startAt: v ? dayStart(v) : null }); }} />
          <span class="fr-hint">{t('frame.tasks.startHelp')}</span>
        </Row>
        <Row label={t('frame.tasks.col.priority')} id="fr-task-priority">
          <span class="fr-seg" role="radiogroup" aria-labelledby="fr-task-priority">
            {PRIORITIES.map((p) => <button key={p} type="button" role="radio" aria-checked={x.priority === p} onClick={() => edit({ priority: p })}>{t(`frame.tasks.priority.${p}`)}</button>)}
          </span>
        </Row>
        <Row label={t('frame.tasks.col.estimate')} id="fr-task-estimate">
          <span class="fr-seg" role="radiogroup" aria-labelledby="fr-task-estimate">
            {ESTIMATES.map((m) => <button key={m} type="button" role="radio" aria-checked={(x.estimate ?? 0) === m} onClick={() => edit({ estimateMinutes: m || null })}>{m ? minutesWords(m) : t('frame.tasks.noEstimate')}</button>)}
          </span>
        </Row>
        <Row label={t('frame.tasks.col.project')} id="fr-task-project">
          <select class="fr-select" value={x.projectKey ?? ''} aria-labelledby="fr-task-project" onChange={(e) => edit({ projectKey: /** @type {HTMLSelectElement} */ (e.currentTarget).value || null })}>
            <option value="">{t('frame.tasks.noProject')}</option>
            {projects.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            {gone && <option value={x.projectKey}>{x.project}</option>}
          </select>
        </Row>
        <Tags x={x} />
        <Blockers x={x} />
      </section>
      <Checklist x={x} />
      <section aria-labelledby="fr-task-notes">
        <h2 class="fr-label" id="fr-task-notes">{t('frame.tasks.notes')}</h2>
        <textarea class="fr-input fr-task-notes" rows={4} value={notes} aria-labelledby="fr-task-notes" placeholder={t('frame.tasks.notesPlaceholder')}
          onInput={(e) => setNotes(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} onBlur={() => { if (notes !== (x.notes ?? '')) edit({ notes: notes || null }); }} />
      </section>
      <section aria-labelledby="fr-task-links">
        <h2 class="fr-label" id="fr-task-links">{t('frame.tasks.links')}</h2>
        {links.length > 0 && (
          <ul class="fr-task-links">
            {links.map((l, i) => (
              <li key={`${l.url}-${i}`}>
                <a class="fr-link" href={l.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{l.title || l.url}</a>
                <button type="button" class="fr-iconbtn" aria-label={t('frame.tasks.removeLink', { url: l.url })} onClick={() => edit({ webLinks: links.filter((_, j) => j !== i) })}><Icon name="close" /></button>
              </li>
            ))}
          </ul>
        )}
        <form class="fr-addform" onSubmit={(e) => {
          e.preventDefault();
          let u; try { u = new URL(link.trim()); } catch { u = null; }
          if (!u || !/^https?:$/.test(u.protocol)) return;
          edit({ webLinks: [...links, { url: u.href }] });
          setLink('');
        }}>
          <input class="fr-input" type="url" value={link} placeholder="https://" aria-label={t('frame.tasks.addLink')} onInput={(e) => setLink(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          <button type="submit" class="fr-btn" disabled={!link.trim()}>{t('frame.tasks.add')}</button>
        </form>
      </section>
      {(x.fromKey || x.sourceKey) && (
        <section class="fr-setcard" aria-labelledby="fr-task-from">
          <h2 class="fr-setcard__title" id="fr-task-from">{t('frame.tasks.from')}</h2>
          {x.fromKey && <p><a class="fr-link" href={href(`/${x.fromSection}/item/${encodeURIComponent(x.fromKey)}${x.momentAt != null ? `?t=${Math.floor(x.momentAt)}` : ''}`)}>{`${t(`frame.section.${x.fromSection}`)}: ${x.fromTitle}`}</a>
            {x.momentAt != null && <span class="fr-hint">{` · ${t('frame.addTask.at', { time: clockOf(x.momentAt) })}`}</span>}</p>}
          {x.momentQuote && <blockquote class="fr-moment__quote">{x.momentQuote}</blockquote>}
          {x.sourceKey && <p class="fr-hint">{t('frame.tasks.fromRule', { name: x.sourceName })}</p>}
        </section>
      )}
      <details class="fr-task-history">
        <summary class="fr-label">{t('frame.tasks.history', { n: events.length })}</summary>
        <ul class="fr-hint">
          {events.map((e, i) => {
            const d = parse(e.detail);
            return <li key={i}><time dateTime={new Date(e.at).toISOString()} title={exact(e.at)}>{when(e.at)}</time>{` · ${t(`frame.tasks.event.${e.kind}`, { on: d?.on ?? '', due: d?.due ? dueWords({ dueAt: d.due }, at) : t('frame.tasks.noDue') })}`}</li>;
          })}
        </ul>
      </details>
    </article>
  );
}
