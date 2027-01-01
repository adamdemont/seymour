// What never leaves this device (docs/security-and-sync.md, "Records that stay on one device"). One function decides, and every
// way out asks it: changes for other devices, the copy in a cloud folder, anything shared. When in doubt, a row stays.
// Rows are plain: known by "Table|Key", with links written as "@Key".

/** Private lists you can choose to send, one setting for each. Off unless the setting says "true" on this device. */
export const CHOICES = { 'sync-cycle': ['CycleLog', 'BirthControl'], 'sync-pregnancy': ['Pregnancies', 'PregnancyBabies', 'PregnancyTimers'], 'sync-recovery': ['CravingLog', 'RecoveryPaths', 'RecoveryReasons', 'RecoverySlips'], 'sync-ballot-notes': ['BallotChoices'] };
/** Columns that say as much as the private list beside them. */
const WITH = { HealthProfiles: { CycleStage: 'sync-cycle', TypicalCycleDays: 'sync-cycle', TypicalPeriodDays: 'sync-cycle' } };
/** Worked out or fetched by each device for itself, or about this device. They say nothing private, so a row that points to one still goes, without the link. */
export const OWN_COPY = new Set(['ReferencePacks', 'RadioAlarms', 'WeatherObservations', 'WeatherForecasts', 'ForecastChecks', 'ClimateNormals', 'StormUpdates', 'StormUpdatePlaces', 'HazardEvents', 'WaterReadings', 'FeedHealth', 'PostLinks', 'PostMatches', 'ThreadReplies', 'OfflineCopies', 'CalendarEventRepeats', 'Facts', 'Notifications', 'Logs', 'LibraryLock', 'SyncFolders', 'DigitalUseDays', 'RecentSearches', 'OutsideRequests', 'AIRequests', 'RecordChanges', 'ChangeBatches']);
/** About one device only, in lists that do go. */
const ABOUT_ME = { AppDevices: ['IsThisDevice', 'WaitingChanges', 'StorageUsedBytes', 'IsStoragePersistent', 'CanRunAI', 'CanRunAIReason', 'LastSyncedAt'], ModuleSettings: ['OpenCount', 'FirstOpenedAt', 'LastOpenedAt'], RecordMarks: ['OpenCount', 'LastOpenedAt'], OutsideServices: ['LastUsedAt'] };
/** Settled: protection orders, crime victim, custody safety and immigration records stay, with no setting to change it. */
const ALWAYS = new Set(['ProtectiveOrders', 'ProtectiveOrderReports', 'ImmigrationCases', 'ImmigrationStatusUpdates']);
const MATTERS = new Set(['Protective order', 'Crime victim', 'Immigration']);
/** Things a private record points to that would give it away. People, doctors, places and accounts say nothing by themselves, so they go. */
const TELLING = new Set(['Attachments', 'CalendarEvents', 'Lists', 'Projects', 'Tasks', 'PersonDocuments', 'Transactions', 'PersonMedications', 'HealthDevices', 'Surgeries', 'Habits', 'CourtCases', 'Incidents', 'SentDocuments', 'JournalEntries', 'Goals', 'SavingsGoals']);
const NAMES_TABLE = /Table(Name)?$|^Series[AB]$/; const HOLDS_KEYS = /JSON$|Filters$|FieldValues$|FilledValues$|KeptValues$|GuessFields$/;

const cut = (id) => { const i = id.indexOf('|'); return [id.slice(0, i), id.slice(i + 1)]; };
const yes = (v) => v === true || v === 1 || v === '1' || v === 'true';

export class Stays {
  /** @param {any} tables */
  constructor(tables) {
    this.tables = tables; this.about = new Map();
    for (const t of tables.values()) { const names = new Set(t.columns.map((c) => c.name)); this.about.set(t.name, { links: t.columns.filter((c) => c.references), pairs: t.columns.filter((c) => /EntityKey$/.test(c.name)).map((c) => { const type = c.name.replace(/Key$/, 'Type'); return [names.has(type) ? type : 'EntityType', c.name]; }).filter(([type]) => names.has(type)), tables: t.columns.filter((c) => NAMES_TABLE.test(c.name)).map((c) => c.name), keys: t.columns.filter((c) => HOLDS_KEYS.test(c.name)).map((c) => c.name), home: t.meta?.home }); }
  }
  /** What the settings on this device say: which tables and fields are private. */
  choices(rows) {
    const on = new Set(); const off = new Set(); for (const [id, r] of rows) { if (!r || r.TrashedAt) continue; if (id.startsWith('Settings|') && r.SettingKey in CHOICES && yes(r.SettingValue)) on.add(r.SettingKey); if (id.startsWith('ModuleSettings|') && r.SyncChoice === 'This device only') off.add(r.ModuleCode); }
    const open = new Set(Object.entries(CHOICES).filter(([k]) => on.has(k)).flatMap(([, l]) => l)); const tables = new Set(ALWAYS);
    for (const t of this.tables.values()) if ((t.meta?.device && !OWN_COPY.has(t.name) && !open.has(t.name)) || (t.meta?.home && off.has(t.meta.home))) tables.add(t.name);
    return { on, tables };
  }
  /** Every row that stays: a Set of "Table|Key". rows: a Map, or a plain object, of all of them. */
  all(given) {
    const rows = given instanceof Map ? given : new Map(Object.entries(given)); const { tables } = this.choices(rows); const stay = new Set(); const line = []; const words = new RegExp(`\\b(?:${[...tables].join('|')})\\b`);
    const add = (id) => { if (!stay.has(id) && rows.get(id)) { stay.add(id); line.push(id); } }; const from = new Map(); const note = (to, id) => { (from.get(to) ?? from.set(to, []).get(to)).push(id); };
    const held = []; for (const [id, r] of rows) {
      if (!r) continue; const [t] = cut(id); const a = this.about.get(t); if (!a || OWN_COPY.has(t)) continue;
      for (const c of a.links) if (typeof r[c.name] === 'string' && r[c.name][0] === '@') note(`${c.references}|${r[c.name].slice(1)}`, id);
      for (const [type, key] of a.pairs) if (r[type] && r[key]) note(`${r[type]}|${r[key]}`, id);
      for (const c of a.keys) if (typeof r[c] === 'string') for (const w of new Set(r[c].match(/[\w-]{6,}/g) ?? [])) held.push([w, id]);
      if (tables.has(t) || (t === 'LegalMatters' && (MATTERS.has(r.MatterType) || r.SafeContactText || r.SafeAddressID)) || a.tables.some((c) => typeof r[c] === 'string' && words.test(r[c])) || a.pairs.some(([type]) => tables.has(r[type])) || a.links.some((c) => c.required && OWN_COPY.has(c.references))) add(id); // the last: it would arrive without what it needs
      if (t === 'RecordMarks' && yes(r.StaysOnDevice) && !r.TrashedAt && r.EntityType && r.EntityKey) { add(id); add(`${r.EntityType}|${r.EntityKey}`); }
    }
    const keyed = new Map(); for (const [w, id] of held) (keyed.get(w) ?? keyed.set(w, []).get(w)).push(id);
    while (line.length) {
      const id = line.pop(); const [t, k] = cut(id); const r = rows.get(id);
      for (const x of from.get(id) ?? []) add(x); for (const x of keyed.get(k) ?? []) add(x); // what points to it
      for (const c of this.about.get(t).links) if (TELLING.has(c.references) && typeof r[c.name] === 'string') add(`${c.references}|${r[c.name].slice(1)}`);
    }
    return stay;
  }
  /** A row as it may leave, or null when it stays. stay: what all() gave. on: the private lists switched on here. */
  out(id, r, stay, on = new Set()) {
    const [t] = cut(id); const a = this.about.get(t); if (!r || !a || stay.has(id) || OWN_COPY.has(t)) return null; if (t === 'Settings' && (r.Scope === 'This device' || r.SettingKey in CHOICES)) return null;
    const o = { ...r }; delete o.ID; for (const c of ABOUT_ME[t] ?? []) delete o[c]; for (const [c, s] of Object.entries(WITH[t] ?? {})) if (!on.has(s)) delete o[c]; for (const c of a.links) if (OWN_COPY.has(c.references)) delete o[c.name]; return o;
  }
  /** Columns this device never sends, for Merge's `leave`. */
  leaves(on = new Set()) { return (t, c) => !!(ABOUT_ME[t]?.includes(c) || (WITH[t]?.[c] && !on.has(WITH[t][c])) || OWN_COPY.has(this.about.get(t)?.links.find((l) => l.name === c)?.references)); }
}
