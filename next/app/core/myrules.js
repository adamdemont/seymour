// Rules you made or copied, read from the Rules and RuleActions rows and turned into the same data the ready-made ones use.
import { today, addTo, toDay } from './dates.js';
import { repeatDays } from './repeat.js';

const json = (x, or) => { if (!x) return or; try { return JSON.parse(x); } catch { return or; } };
const oneLine = (x) => { const s = String(x ?? '').trim().replace(/[.]$/, ''); return s && !/^[A-Z][A-Z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s; };
export const isOwn = (x) => !x.IsBuiltIn || !!x.RuleKey?.startsWith('own-');
export const ruleKey = (x) => x.RuleKey || x.Key;

/** Inside "each matching record", a plain {Name} is that record's when it has the field, and the first record's when it doesn't. */
const aim = (store, v, table, name) => (typeof v === 'string' ? v.replace(/\{([A-Za-z]\w*)/g, (m, c) => (store.t(table).byName.has(c) || c === 'title' ? `{${name}.${c}` : m)) : Array.isArray(v) ? v.map((x) => aim(store, x, table, name)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, aim(store, x, table, name)])) : v);

/** One row of RuleActions as steps the engine runs. */
function stepOf(store, a) {
  const each = a.ActsOn === 'Each matching record' || a.ActsOn === 'First matching record'; const t = a.TargetTable && store.tables.has(a.TargetTable) ? store.t(a.TargetTable) : null; const who = each ? 'match' : 'row'; const from = each ? a.MatchTable ?? a.TargetTable : null; if (each && !store.tables.has(from)) return [];
  const fill = (v) => (each ? aim(store, v, from, 'match') : v); const set = fill(json(a.FieldValues, {})); const msg = fill(a.MessageText ?? ''); const later = a.DelayDays ? ` + ${a.DelayDays} days` : ''; const bare = msg.replace(/[?.]$/, '') || '{title}';
  const add = (table, x, extra = {}) => { const tb = store.t(table); return { add: table, set: { ...x }, ...(tb.byName.has('EntityType') && tb.byName.has('EntityKey') && !('EntityKey' in x) ? { about: who } : {}), ...(a.UnlessFilters ? { unless: [{ fits: fill(json(a.UnlessFilters, {})) }] } : {}), ...extra }; };
  const mark = (x) => ({ mark: who, set: x });
  const it = {
    'Add record': () => (t ? add(a.TargetTable, { ...set, ...(a.TargetTable === 'Tasks' && a.DelayDays && !set.StartDate ? { StartDate: `{today${later}}` } : {}) }) : null), 'Change record': () => ({ change: who, set }),
    'Start checklist': () => { const k = store.get('TaskTemplates', a.TaskTemplateID)?.Key; return k ? { checklist: k, date: '{today}', about: who } : null; }, Remind: () => add('RecordReminders', { Label: bare, MinutesBefore: 0, RemindAt: `{today${later || ' + 1 day'}}` }),
    'Ask a question': () => add('Tasks', { Name: bare, DueDate: `{today + ${7 + (a.DelayDays ?? 0)} days}` }), 'Show on Home': () => mark({ IsPinned: 1 }), 'Stop reminders': () => mark({ NoReminders: 1 }), 'Draft a letter': () => { const x = store.get('Templates', a.TemplateID); return x ? add('Tasks', { Name: `Write: ${x.Name}`, DueDate: `{today + 3 days}` }) : null; },
    'Add a tag': () => (a.TagID ? add('RecordTags', { TagID: a.TagID }, { once: true }) : null), 'Add to a list': () => (a.ListID ? add('ListItems', { ListID: a.ListID, Text: `{${who}.title}` }) : null), 'Link records': () => (each ? { link: ['row', 'match'] } : null),
  }[a.ActionType]?.(); if (!it) return [];
  const cond = json(a.Condition, null); const when = cond ? (Array.isArray(cond) ? cond : [{ fits: cond, on: 'row' }]) : null; const opt = a.IsOptional ? { optional: a.MessageText || { 'Add a tag': `Add the tag ${store.get('Tags', a.TagID)?.Name ?? ''}` }[a.ActionType] || `${a.ActionType}${a.TargetTable ? `: ${a.TargetTable.replace(/(?<=[a-z])(?=[A-Z])/g, ' ').toLowerCase()}` : ''}`, step: a.ID } : {};
  if (each) return [{ each: 'match', table: from, where: [{ fits: json(a.MatchFilters, {}) }], limit: a.ActsOn === 'First matching record' ? 1 : 200, ...(when ? { if: when } : {}), do: [it], ...opt }];
  return [{ ...it, ...(when ? { if: when } : {}), ...opt }];
}
/** The engine's version of one of your rules, or null when nothing here can start it (news from outside, a table that is gone). */
export function savedRule(store, x, ready = []) {
  const base = { key: ruleKey(x), id: x.ID, name: x.Name, when: x.WhenText, then: x.ThenText, why: x.WhyText, mode: x.Mode, modules: (x.ModuleCodes ?? '').split(/\s*,\s*/).filter(Boolean) }; const cond = json(x.Condition, null);
  // Rules made before rules had steps of their own.
  if (cond?.task) { const c = cond; return { ...base, trigger: { table: x.TriggerTable, ...(c.days !== undefined ? { daily: true, once: `{${c.field}}`, if: [[c.field, 'within', [0, Number(c.days)]]] } : { event: c.event ?? 'added', if: c.field ? [[c.field, 'is', c.value]] : [] }) }, say: c.task, do: [{ add: 'Tasks', about: 'row', set: { Name: `${c.task}: {title}`, DueDate: `{today + ${Number(c.after ?? 1)} days}` } }] }; }
  const actions = store.where('RuleActions', { RuleID: x.ID }).sort((a, b) => a.SortOrder - b.SortOrder); const from = !actions.length && x.CopiedFromRuleID ? ready.find((r) => r.key === store.get('Rules', x.CopiedFromRuleID)?.RuleKey) : null;
  const table = x.TriggerTable ?? x.EntityType ?? 'Rules'; if (!store.tables.has(table)) return null; const f = store.t(table).byName.has(x.TriggerField ?? '') ? x.TriggerField : null;
  const conds = cond ? (Array.isArray(cond) ? cond : [{ fits: cond }]) : []; const once = { 'New value': x.OncePerField && `{${x.OncePerField} | none}`, Day: '{today}', 'Every time': '{now}' }[x.OncePer] || undefined; let trigger;
  if (from) trigger = { ...from.trigger, if: conds.length ? conds : from.trigger.if };
  else if (x.TriggerEvent === 'Added') trigger = { table, event: 'added', if: conds, once }; else if (x.TriggerEvent === 'Changed') trigger = { table, event: 'changed', if: [...(f ? [{ changed: f }, x.TriggerValue ? [f, 'is', x.TriggerValue] : [f, 'filled']] : []), ...conds], once }; else if (x.TriggerEvent === 'Moved to Trash') trigger = { table, event: 'trashed', if: conds, once };
  else if (x.TriggerEvent === 'Date near' && f) trigger = { table, daily: true, if: [[f, 'within', [0, x.LeadDays ?? 7]], ...conds], once: `{${f}}` }; else if (x.TriggerEvent === 'Daily check') trigger = { table, daily: true, if: conds, once }; else if (x.TriggerEvent === 'On a schedule' && x.ScheduleRule) trigger = { table, daily: true, schedule: x.ScheduleRule, if: conds }; else return null;
  const ask = actions.find((a) => a.ActionType === 'Ask a question' && !a.IsOptional); const wait = Math.max(0, ...actions.filter((a) => a.ActionType === 'Ask a question').map((a) => a.DelayDays ?? 0));
  return { ...base, trigger, only: x.EntityKey && x.TriggerTable !== null ? x.EntityKey : null, look: from ? from.look : json(x.LookFirst, []), say: from ? from.say : ask?.MessageText || (x.EntityKey || table !== 'Rules' ? `{title}: ${oneLine(x.ThenText)}.` : x.ThenText), do: from ? from.do : actions.flatMap((a) => stepOf(store, a)), wait };
}
/** The latest day in the past week that a schedule named, so a day the app stayed closed is not missed. */
export function scheduledDay(rule, created, now = today()) {
  const m = /BYMONTH=([\d,]+)/.exec(rule); const months = m?.[1].split(',').map(Number); let r = rule.replace(/;?BYMONTH=[\d,]+/, '').replace(/^;/, ''); if (months) r = r.replace('FREQ=YEARLY', 'FREQ=MONTHLY'); const start = toDay(created); const week = addTo(now, -6, 'day'); const from = week > start ? week : start;
  return repeatDays(r, months ? `${start.slice(0, 7)}-01` : start, from, now).filter((d) => !months || months.includes(Number(d.slice(5, 7)))).at(-1) ?? null;
}
/** Your own copy of a ready-made rule, with everything it had, off until you turn it on. */
export function copyRule(store, x) {
  const skip = new Set(['ID', 'Key', 'CreatedAt', 'UpdatedAt', 'TrashedAt', 'RuleKey', 'AcceptedCount', 'DeclinedCount', 'LastRanAt', 'IsBuiltIn', 'IsOn', 'CopiedFromRuleID', 'PausedUntilDate']); const rest = Object.fromEntries(Object.entries(x).filter(([k, v]) => !skip.has(k) && v !== null));
  return store.group(`Copied the rule: ${x.Name}`, 'Edit', () => { const c = store.save('Rules', { ...rest, Name: `${x.Name}, my way`, IsBuiltIn: 0, IsOn: 0, CopiedFromRuleID: x.ID }); for (const a of store.where('RuleActions', { RuleID: x.ID })) store.save('RuleActions', { ...Object.fromEntries(Object.entries(a).filter(([k, v]) => !skip.has(k) && v !== null)), RuleID: c.ID }); return c; });
}
