// Bring in a LinkedIn data export (Résumé, December 16): the .zip LinkedIn emails when you ask
// for a copy of your data (Settings & Privacy > Data privacy > Get a copy of your data). Read on
// this device only; nothing is sent anywhere and no LinkedIn account is connected. Positions
// become Experience, Skills become Skills, Certifications become Certifications (a license
// number keeps only its last four characters), each saved the way its form would save it, and
// rows already here (the same name) are left alone. Your name and city from Profile fill the top
// of your résumés when they're empty. One Undo takes it all back.

import { useMemo, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { trashRecord } from '@db/v2/records.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { unzip, parseDelimited, sheetOf } from '../sheet-read.js';
import { matchColumns, planRows } from '../ImportPanel.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../sheet-read.js').Sheet} Sheet */

/** Whether the panel is open (Experience's "Bring in LinkedIn" opens it). */
export const linkedInOpen = signal(false);

/** The export's files Seymour reads, and the Résumé tab each goes to. */
export const FILES = /** @type {const} */ ([['Positions.csv', 'experience'], ['Skills.csv', 'skills'], ['Certifications.csv', 'certifications']]);

/**
 * The export's sheets by file name (its folders ignored), and Profile's name and city.
 * @param {ArrayBuffer} buf @returns {Promise<{ sheets: { [file: string]: Sheet }, profile: { name: string, location: string } | null }>}
 */
export async function readExport(buf) {
  const zip = unzip(buf);
  /** @type {{ [file: string]: Sheet }} */ const sheets = {};
  let profile = null;
  for (const [path, read] of zip) {
    const file = path.split('/').pop() ?? '';
    if (![...FILES.map((f) => f[0]), 'Profile.csv'].includes(file)) continue;
    const rows = parseDelimited(new TextDecoder().decode(await read()));
    if (!rows.length) continue;
    const sheet = sheetOf(file, rows);
    if (file === 'Profile.csv') {
      const col = (/** @type {string} */ h) => sheet.headers.findIndex((x) => x.toLowerCase() === h);
      const r = sheet.rows[0] ?? [];
      const name = [r[col('first name')], r[col('last name')]].filter(Boolean).join(' ').trim();
      const location = (r[col('geo location')] ?? r[col('location')] ?? '').trim();
      profile = name || location ? { name, location } : null;
    } else sheets[file] = sheet;
  }
  return { sheets, profile };
}

/** @param {{ m: RecordModule, all: { [tab: string]: any[] } }} props */
export function LinkedInPanel({ m, all }) {
  if (!linkedInOpen.value) return null;
  return <Panel m={m} all={all} />;
}

/** @param {{ m: RecordModule, all: { [tab: string]: any[] } }} props */
function Panel({ m, all }) {
  useWords('resume');
  const queries = m.picks ?? [];
  const results = queries.map((q) => /** @type {any[] | null} */ (useQuery(q).result.value ?? null));
  const [found, setFound] = useState(/** @type {Awaited<ReturnType<typeof readExport>> | null} */ (null));
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { linkedInOpen.value = false; };
  const picks = Object.fromEntries(queries.map((q, i) => [q, results[i] ?? []]));
  // Each file's rows planned into its tab; names one file makes (an organization) are shared.
  const plans = useMemo(() => {
    if (!found || results.some((r) => r === null)) return null;
    const made = new Map();
    return FILES.filter(([file]) => found.sheets[file]).map(([file, tabId]) => {
      const tab = /** @type {import('../RecordsScreen.jsx').RecordTab} */ (m.tabs.find((x) => x.id === tabId));
      const sheet = found.sheets[file];
      const cols = matchColumns(m, tab.fields, sheet.headers);
      const rows = planRows(m, tab, sheet, cols, all[tabId] ?? [], picks, made);
      return { file, tab, going: rows.filter((r) => !r.bad.length && !r.dup), here: rows.filter((r) => r.dup).length, skipped: rows.filter((r) => r.bad.length).length };
    });
  }, [found, ...results]);
  const me = /** @type {{ name?: string, location?: string } | null} */ (pref('resume.contact'));
  const fillMe = found?.profile && !me?.name ? found.profile : null;
  const total = (plans ?? []).reduce((n, p) => n + p.going.length, 0);

  const pick = async (/** @type {Event} */ e) => {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    if (!file) return;
    try {
      if (file.size > 300_000_000) throw new Error('too-big');
      const x = await readExport(await file.arrayBuffer());
      if (!Object.keys(x.sheets).length && !x.profile) { setFailed(t('frame.resume.li.nothing')); return; }
      setFound(x); setFailed('');
    } catch { setFailed(t('frame.resume.li.failed')); }
  };
  const run = async () => {
    if (!plans || (!total && !fillMe)) return;
    setBusy(true);
    const now = Date.now();
    for (const p of plans) for (let i = 0; i < p.going.length; i += 200) await library.change(p.going.slice(i, i + 200).flatMap((x) => x.changes));
    if (fillMe) await setPref('resume.contact', { ...(me ?? {}), name: fillMe.name, location: me?.location || fillMe.location });
    const undo = plans.flatMap((p) => [...trashRecord(p.tab.table, p.going.map((x) => x.key), now),
      ...p.going.flatMap((x) => x.created).map((c) => { const [table, key] = c.split(' '); return { o: /** @type {const} */ ('set'), t: table, k: key, v: { TrashedAt: now } }; })]);
    say(t('frame.resume.li.done', { n: total }), undo.length ? () => library.change(undo) : undefined, undo.length ? t('frame.undo') : undefined);
    setBusy(false);
    close();
  };
  return (
    <FormSheet open onClose={close} id="fr-linkedin" title={t('frame.resume.li.title')} onSubmit={run} onClear={() => { setFound(null); setFailed(''); }}
      submit={found ? t('frame.resume.li.go', { n: total }) : t('frame.resume.li.title')} canSubmit={Boolean(found && (total > 0 || fillMe))} busy={busy}>
      <p class="fr-hint is-wide fr-imp__intro"><Icon name="lock" />{t('frame.records.imp.private')}</p>
      {!found && (
        <>
          <ol class="is-wide fr-li__steps">
            <li>{t('frame.resume.li.step1')} <a href="https://www.linkedin.com/mypreferences/d/download-my-data" target="_blank" rel="noopener noreferrer">{t('frame.resume.li.step1Link')}</a></li>
            <li>{t('frame.resume.li.step2')}</li>
            <li>{t('frame.resume.li.step3')}</li>
          </ol>
          <Field label={t('frame.resume.li.file')} wide>
            <input class="fr-input" type="file" accept=".zip,application/zip" onChange={pick} />
          </Field>
          {failed && <p class="fr-hint fr-records__error" role="alert">{failed}</p>}
        </>
      )}
      {found && plans && (
        <div class="is-wide" role="status">
          <ul class="fr-li__found">
            {plans.map((p) => (
              <li key={p.file}>
                <strong>{t(`frame.resume.tab.${p.tab.id}`)}</strong>{' '}
                {t('frame.resume.li.rows', { n: p.going.length })}
                {p.here > 0 && <span class="fr-hint"> {t('frame.resume.li.here', { n: p.here })}</span>}
                {p.skipped > 0 && <span class="fr-hint"> {t('frame.resume.li.skipped', { n: p.skipped })}</span>}
              </li>
            ))}
            {fillMe && <li><strong>{t('frame.resume.contact')}</strong> {[fillMe.name, fillMe.location].filter(Boolean).join(', ')}</li>}
          </ul>
          {plans.length === 0 && !fillMe && <p class="fr-hint">{t('frame.resume.li.nothing')}</p>}
        </div>
      )}
    </FormSheet>
  );
}
