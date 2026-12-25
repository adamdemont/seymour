// "What is missing?": the blanks worth asking about. The questions are rows (GapQuestions), so any can be turned off or added.
import { today, addTo, daysBetween, toDay, clock } from './dates.js';
import { fits } from './query.js';

/** Open questions, what matters most first: { t, row, col, q, why, level, g, ask }. g is a saved GapChecks row, ask is the ready-made question. */
export function gaps(store) {
  const now = today(); const on = (code) => !code || store.one('ModuleSettings', { ModuleCode: code })?.IsOn !== 0; const checks = store.all('GapChecks'); const known = new Map(checks.map((g) => [`${g.EntityType}|${g.EntityKey}|${g.FieldName}`, g])); const out = [];
  const muted = new Set(store.all('SuggestionMutes').filter((m) => !m.MutedUntilDate || m.MutedUntilDate >= now).map((m) => `${m.SuggestionKind}|${m.EntityKey ?? ''}`));
  for (const g of checks) if (g.Status === 'Open' || (g.Status === 'Later' && (!g.AskAgainDate || g.AskAgainDate <= now))) { const row = store.byKey(g.EntityType, g.EntityKey); if (row && !row.TrashedAt && !store.secret(g.EntityType, row) && store.t(g.EntityType).byName.has(g.FieldName) && (row[g.FieldName] ?? null) === null) out.push({ t: g.EntityType, row, col: g.FieldName, q: g.Question, why: g.WhyText, level: g.Importance, g, ask: store.get('GapQuestions', g.GapQuestionID) }); }
  for (const a of store.all('GapQuestions')) {
    if (!a.IsOn || !on(a.ModuleCode) || !store.tables.get(a.TableName)?.byName.has(a.FieldName) || muted.has(`${a.Key}|`)) continue;
    for (const r of store.all(a.TableName)) if ((r[a.FieldName] ?? null) === null && !known.has(`${a.TableName}|${r.Key}|${a.FieldName}`) && !(a.MaxAgeDays && daysBetween(toDay(r.CreatedAt), now) > a.MaxAgeDays) && fits(store, a.TableName, r, a.Filters ?? '{}')) out.push({ t: a.TableName, row: r, col: a.FieldName, q: a.QuestionText.replace(/\{name\}/g, store.title(a.TableName, r)), why: a.WhyText, level: a.Importance, g: null, ask: a });
  }
  return out.sort((a, b) => a.level - b.level);
}
/** Saves an answer: Filled, Does not apply, or Later (it comes back in a month). A value goes in the field at the same time, as one step. */
export function answerGap(store, x, status, value = undefined) {
  return store.group(status === 'Filled' ? `Filled in: ${x.q}` : `${status}: ${x.q}`, 'Edit', () => { if (status === 'Filled') store.save(x.t, { [x.col]: value }, { id: x.row.ID }); return store.save('GapChecks', { EntityType: x.t, EntityKey: x.row.Key, FieldName: x.col, Question: x.q, WhyText: x.why, Importance: x.level, GapQuestionID: x.ask?.ID ?? null, Status: status, AnsweredAt: clock.now(), AskAgainDate: status === 'Later' ? addTo(today(), 30, 'day') : null }, { id: x.g?.ID ?? null }); });
}
