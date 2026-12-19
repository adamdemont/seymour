// The schema copy commons' tools read (scripts/commons-migrations.mjs), and the rules from
// commons that Seymour's tables keep (docs/commons.md, "Commons tools").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { MIRROR, mirror } from './commons-migrations.mjs';

const root = new URL('..', import.meta.url);

test('migrations/ holds the schema as it is now, and nothing else', () => {
  assert.deepEqual(readdirSync(new URL('migrations', root)), [MIRROR.split('/')[1]]);
  assert.equal(readFileSync(new URL(MIRROR, root), 'utf8'), mirror(), 'Run node scripts/commons-migrations.mjs, then npm run db:types');
});

test('every table keeps the commons rules Seymour shares: PascalCase names, under 100 columns, no secrets', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('db/v2/schema.sql', root), 'utf8'));
  // Search indexes' own tables (ItemSearch_data and the like) are SQLite's, not Seymour's.
  const virtual = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND sql LIKE 'CREATE VIRTUAL%'").all().map((r) => String(r.name));
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => String(r.name))
    .filter((n) => !virtual.includes(n) && !virtual.some((v) => n.startsWith(`${v}_`)));
  assert.ok(tables.length > 50);
  const secret = /(password|passwd|passphrase|secret|apikey|api_key|accesstoken|refreshtoken|privatekey|ssn|socialsecurity|cardnumber|cvv|accountnumber|routingnumber|licensenumber|passportnumber|recoverycode)/i;
  // Columns whose names mention a password but hold none (commons OnlineAccounts).
  const named = new Set(['OnlineAccounts.PasswordManagerEntry', /* the entry's name in a password manager */ 'OnlineAccounts.LastPasswordChangeDate' /* a date */,
    'GatheringGuests.AccessNeeds' /* a guest's access needs ("acceSSNeeds" isn't an SSN) */,
    'PayStubs.SocialSecurityTax' /* dollars withheld for Social Security, not a number */,
    'LocalServices.LicenseNumber' /* a contractor's public business license, to look up; never a person's ID */]);
  const problems = [];
  for (const t of tables) {
    if (!/^[A-Z][A-Za-z0-9]*$/.test(t)) problems.push(`${t}: table names are PascalCase`);
    const cols = db.prepare(`PRAGMA table_info(${t})`).all().map((c) => String(c.name));
    if (cols.length >= 100) problems.push(`${t}: ${cols.length} columns`);
    for (const c of cols) {
      if (!/^[A-Z][A-Za-z0-9]*$/.test(c)) problems.push(`${t}.${c}: column names are PascalCase`);
      if (secret.test(c) && !/(lastfour|last4|hint)/i.test(c) && !named.has(`${t}.${c}`)) problems.push(`${t}.${c}: looks like a secret`);
    }
  }
  assert.deepEqual(problems, []);
});

test('commons.json lists only tables Seymour has', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('db/v2/schema.sql', root), 'utf8'));
  const has = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => String(r.name)));
  const listed = Object.keys(JSON.parse(readFileSync(new URL('commons.json', root), 'utf8')).tables);
  assert.deepEqual(listed.filter((n) => !has.has(n)), []);
});
