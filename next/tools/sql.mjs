// Turns the planned tables into SQLite: STRICT tables, links, indexes, and the shared registry (Records) that lets any
// row be linked, tagged, dated, costed and searched the same way.
import { guessTitle } from '../app/core/registry.js';
export { guessTitle };

const NOW = "(CAST(unixepoch('subsec') * 1000 AS INTEGER))";
// Tables that can grow into the thousands.
const BIG = new Set('Posts PostBodies Transactions TransactionItems TransactionSplits FoodLog Listens PersonWorks WorkRuns Belongings JournalEntries HealthMeasurements WeatherObservations WeatherDays Sightings CalendarEvents HabitCheckIns MailItems MedicationDoses FlashcardReviews ProductPrices'.split(' '));
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
export const sqlType = (c) => ({ BOOLEAN: 'INTEGER', DATE: 'TEXT', DATETIME: 'INTEGER' }[c.type] ?? (/^DECIMAL/.test(c.type) ? 'REAL' : c.type));
const def = (c) => {
  if (c.default === undefined) return '';
  if (c.default === 'today') return " DEFAULT (date('now', 'localtime'))";
  if (c.default === 'now') return ` DEFAULT ${NOW}`;
  if (c.type === 'BOOLEAN') return ` DEFAULT ${c.default === 'true' ? 1 : 0}`;
  if (/^(INTEGER|REAL|DECIMAL)/.test(c.type)) return ` DEFAULT ${c.default}`;
  return ` DEFAULT ${q(c.default)}`;
};
/** The pairs of columns that point at any record: EntityType + EntityKey, FromEntityType + FromEntityKey... */
export const polyPairs = (t) => t.columns.filter((c) => /EntityType$/.test(c.name) && t.columns.some((k) => k.name === c.name.replace(/Type$/, 'Key'))).map((c) => [c.name, c.name.replace(/Type$/, 'Key')]);

export const REGISTRY = `-- Every row of every table, registered once: what links, tags, reminders, costs and search point at.
-- Kept by the one function that writes rows (app/core/registry.js), never synced: each device works it out itself.
CREATE TABLE Records (
  EntityType TEXT NOT NULL,
  EntityKey TEXT NOT NULL,
  Title TEXT,
  Subtitle TEXT,
  ModuleCode TEXT,
  IsPart INTEGER NOT NULL DEFAULT 0 CHECK (IsPart IN (0, 1)), -- only makes sense inside its parent (an invoice line)
  IsMissing INTEGER NOT NULL DEFAULT 0 CHECK (IsMissing IN (0, 1)), -- a link arrived from another device before its record
  TrashedAt INTEGER,
  CreatedAt INTEGER,
  UpdatedAt INTEGER,
  PRIMARY KEY (EntityType, EntityKey)
) STRICT, WITHOUT ROWID;
CREATE INDEX ix_Records_Title ON Records (Title COLLATE NOCASE) WHERE TrashedAt IS NULL AND IsPart = 0;
CREATE INDEX ix_Records_Module ON Records (ModuleCode, UpdatedAt) WHERE TrashedAt IS NULL;
-- Every meaningful date on any record: Home, the calendar, the expiration radar, reminders and the life timeline read this.
CREATE TABLE RecordDates (
  EntityType TEXT NOT NULL,
  EntityKey TEXT NOT NULL,
  DateField TEXT NOT NULL,
  DateKind TEXT NOT NULL,
  Label TEXT NOT NULL,
  DateValue TEXT NOT NULL, -- 1985, 1985-09 or 1985-09-09
  MonthDay TEXT, -- 09-09, for things that come around each year
  LeadDays INTEGER, -- how early Seymour mentions it unless you choose
  IsDone INTEGER NOT NULL DEFAULT 0 CHECK (IsDone IN (0, 1)),
  ModuleCode TEXT,
  PRIMARY KEY (EntityType, EntityKey, DateField),
  FOREIGN KEY (EntityType, EntityKey) REFERENCES Records (EntityType, EntityKey) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
CREATE INDEX ix_RecordDates_When ON RecordDates (IsDone, DateValue, DateKind);
CREATE INDEX ix_RecordDates_Kind ON RecordDates (DateKind, DateValue);
CREATE INDEX ix_RecordDates_Yearly ON RecordDates (MonthDay) WHERE MonthDay IS NOT NULL;
-- Every amount on any record, for yearly cost, net worth and the year in review.
CREATE TABLE RecordMoney (
  EntityType TEXT NOT NULL,
  EntityKey TEXT NOT NULL,
  MoneyField TEXT NOT NULL,
  MoneyKind TEXT NOT NULL,
  Amount REAL NOT NULL,
  MoneyDate TEXT,
  TransactionKey TEXT, -- two rows naming the same transaction are one payment
  ModuleCode TEXT,
  PRIMARY KEY (EntityType, EntityKey, MoneyField),
  FOREIGN KEY (EntityType, EntityKey) REFERENCES Records (EntityType, EntityKey) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
CREATE INDEX ix_RecordMoney_When ON RecordMoney (MoneyKind, MoneyDate);
CREATE VIRTUAL TABLE RecordsSearch USING fts5 (EntityType UNINDEXED, EntityKey UNINDEXED, Title, Body, tokenize = "unicode61 remove_diacritics 2");`;

export function tableSql(t) {
  const L = ['  ID INTEGER PRIMARY KEY AUTOINCREMENT', '  Key TEXT NOT NULL UNIQUE'];
  for (const c of t.columns) {
    let s = `  ${c.name} ${sqlType(c)}`;
    if (c.required) s += ' NOT NULL';
    if (c.unique) s += ' UNIQUE';
    s += def(c);
    if (c.references) s += ` REFERENCES ${c.references} (ID) ON DELETE ${c.required ? 'CASCADE' : guarded(t, c.name) ? 'RESTRICT' : 'SET NULL'}`;
    if (c.type === 'BOOLEAN') s += ` CHECK (${c.name} IN (0, 1))`;
    if (c.type === 'DATE') s += ` CHECK (${c.name} IS NULL OR ${c.name} GLOB '[0-9][0-9][0-9][0-9]*')`;
    L.push(s);
  }
  L.push('  TrashedAt INTEGER', `  CreatedAt INTEGER NOT NULL DEFAULT ${NOW}`, `  UpdatedAt INTEGER NOT NULL DEFAULT ${NOW}`);
  for (const u of t.unique) L.push(`  UNIQUE (${u.join(', ')})`);
  const count = (o) => o.map((c) => `(${c} IS NOT NULL)`).join(' + ');
  for (const o of t.oneOf) L.push(`  CHECK ((${count(o)}) = 1)`);
  for (const o of t.atMostOne) L.push(`  CHECK ((${count(o)}) <= 1)`);
  for (const c of new Set(t.checks)) L.push(`  CHECK (${c})`);
  for (const [a, b] of polyPairs(t)) {
    L.push(`  CHECK ((${a} IS NULL) = (${b} IS NULL))`);
    L.push(`  FOREIGN KEY (${a}, ${b}) REFERENCES Records (EntityType, EntityKey) ON DELETE ${t.columns.find((c) => c.name === b).required ? 'CASCADE' : 'SET NULL'} DEFERRABLE INITIALLY DEFERRED`);
  }
  const out = [`${t.description ? `-- ${t.description}\n` : ''}CREATE TABLE ${t.name} (\n${L.join(',\n')}\n) STRICT;`];
  const ix = new Map();
  const add = (cols, uniq = '', where = '') => { const n = `${uniq ? 'ux' : 'ix'}_${t.name}_${cols.join('_')}${where && uniq ? '_when' : ''}`; if (!ix.has(n)) ix.set(n, `CREATE ${uniq}INDEX ${n} ON ${t.name} (${cols.join(', ')})${where ? ` WHERE ${where}` : ''};`); };
  for (const c of t.columns) if (c.uniqueWhenPresent) add([c.name], 'UNIQUE ', `${c.name} IS NOT NULL`);
  for (const u of t.uniqueWhenPresent) add(u, 'UNIQUE ', u.map((c) => `${c} IS NOT NULL`).join(' AND '));
  for (const u of t.uniqueWhere) add(u.cols, 'UNIQUE ', u.where);
  const lead = new Set([...t.unique.map((u) => u[0]), ...t.columns.filter((c) => c.unique).map((c) => c.name)]);
  // One person's library is small, so an index on every link would only make it bigger and slower to create (measured
  // December 24: 5,137 indexes took 4 seconds and 22 MB). Child lists, the shared tables and the few long tables get one.
  const big = BIG.has(t.name) || t.file?.startsWith('x-');
  for (const c of t.columns) if (c.references && !lead.has(c.name) && (c.required || big)) add([c.name]);
  for (const p of polyPairs(t)) if (!t.unique.some((u) => p.every((x, i) => u[i] === x)) && (big || t.columns.find((c) => c.name === p[1]).required)) add(p);
  for (const i of t.indexes) add(i);
  return [...out, ...ix.values()].join('\n');
}

// Links in a "one of these must be filled" rule: emptying one would break the rule, so the Trash asks first instead.
const guarded = (t, n) => t.oneOf.some((o) => o.includes(n)) || t.checks.some((c) => new RegExp(`\\b${n} IS NOT NULL\\b`).test(c) && / OR /.test(c) && !/IS NULL/.test(c));

export function fullSql(tables) {
  const list = [...tables.values()];
  return ['PRAGMA foreign_keys = ON;', REGISTRY, ...list.map(tableSql)].join('\n\n');
}
