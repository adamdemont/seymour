// Family > Family tree's own code (expert pass, December 19): GEDCOM files in and out (read and
// written on this device), interview questions for a family story, and the free places to search
// for records about a person.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { createdKey } from '../../record-save.js';
import { download } from '../../reading.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { readGedcom, writeGedcom } from '../../gedcom.js';
import { Facts, Letter, Links, help, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Gedcom({ all }) {
  useWords('familytree');
  const known = /** @type {{ key: string, name: string }[]} */ (useQuery('spec.names.People').result.value ?? []);
  const links = all.family ?? [];
  const [read, setRead] = useState(/** @type {ReturnType<typeof readGedcom> | null} */ (null));
  const exportFile = () => {
    const keys = new Set(links.flatMap((l) => [l.PersonID, l.RelatedPersonID]));
    const people = known.filter((p) => keys.has(p.key));
    download('family-tree.ged', writeGedcom(people, links.map((l) => ({ person: l.PersonID, related: l.RelatedPersonID, type: l.RelationshipType }))), 'text/plain');
  };
  const pick = async (/** @type {Event} */ e) => {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    if (!file) return;
    if (file.size > 20_000_000) { say(t('frame.familytree.ged.tooBig')); return; }
    setRead(readGedcom(await file.text()));
  };
  const save = async () => {
    if (!read) return;
    const now = Date.now();
    const byName = new Map(known.map((p) => [p.name.toLowerCase(), p.key]));
    const twice = new Set(read.people.map((p) => p.name.toLowerCase()).filter((n, i, a) => a.indexOf(n) !== i));
    // A person of a name you have is that person; two of one name in the file are told apart by birth year.
    const key = new Map(read.people.map((p) => {
      const n = p.name.toLowerCase();
      return [p.id, twice.has(n) ? createdKey('person', `${p.name} ${p.born || p.id}`) : (byName.get(n) ?? createdKey('person', p.name))];
    }));
    const have = new Set(known.map((p) => p.key));
    /** @type {any[]} */ const changes = [];
    for (const p of read.people) {
      const k = /** @type {string} */ (key.get(p.id));
      if (!have.has(k)) { changes.push({ o: 'put', t: 'People', k, v: { Name: twice.has(p.name.toLowerCase()) && p.born ? `${p.name} (${p.born})` : p.name, CreatedAt: now } }); have.add(k); }
    }
    for (const l of read.links) {
      const a = /** @type {string} */ (key.get(l.person)); const b = /** @type {string} */ (key.get(l.related));
      // Its own key, so reading the same file again changes nothing.
      changes.push(...addRecord('PersonRelationships', { PersonID: a, RelatedPersonID: b, RelationshipType: l.type }, now, `rel:${a}>${l.type.toLowerCase()}>${b}`).changes);
    }
    await library.change(changes);
    say(t('frame.familytree.ged.saved', { people: read.people.length, links: read.links.length }));
    setRead(null);
  };
  return (
    <>
      <div class="fr-toolfile">
        <label class="fr-label" for="fr-ged-file">{t('frame.familytree.ged.pick')}</label>
        <input id="fr-ged-file" type="file" accept=".ged,.gedcom,text/plain" onChange={pick} />
        <p class="fr-hint">{t('frame.familytree.ged.how')}</p>
      </div>
      {read && (
        <>
          <Facts heading={t('frame.familytree.ged.found')} rows={[[t('frame.familytree.ged.people'), read.people.length], [t('frame.familytree.ged.links'), read.links.length]]} />
          <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={save}><Icon name="upload" />{t('frame.familytree.ged.save')}</button></p>
        </>
      )}
      <p class="fr-toolletter__actions">
        <button type="button" class="fr-btn" disabled={!links.length} onClick={exportFile}><Icon name="download" />{t('frame.familytree.ged.export')}</button>
      </p>
      <p class="fr-hint">{t('frame.familytree.ged.kept')}</p>
    </>
  );
}

const QUESTIONS = ['grew', 'parents', 'grandparents', 'house', 'school', 'work', 'met', 'hard', 'proud', 'changed', 'recipe', 'advice'];

// Questions for a family story, written down as you talk (or typed up from a recording afterward).
function Interview() {
  useWords('familytree');
  const [who, setWho] = useState('');
  const text = [
    t('frame.familytree.iv.title', { who: who || t('frame.familytree.iv.someone'), date: new Date().toLocaleDateString() }), '',
    ...QUESTIONS.flatMap((q) => [t(`frame.familytree.iv.q.${q}`), '', '']),
  ].join('\n');
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-iv-who">{t('frame.familytree.iv.who')}</label>
        <input id="fr-iv-who" class="fr-input" value={who} onInput={(e) => setWho(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <p class="fr-hint">{t('frame.familytree.iv.tips')}</p>
      <Letter name="family-story" label={t('frame.familytree.iv.label')} text={text} />
    </>
  );
}

// The free record collections, with how to search each well.
function Records() {
  useWords('familytree');
  return (
    <>
      <p class="fr-hint">{t('frame.familytree.rec.how')}</p>
      <Links items={[
        { ...help('familysearch'), note: t('frame.familytree.rec.familysearch') },
        { ...help('nara_genealogy'), note: t('frame.familytree.rec.nara') },
        { ...help('chronicling_america'), note: t('frame.familytree.rec.papers') },
        { ...source('wikitree'), note: t('frame.familytree.rec.wikitree') },
      ]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    gedcom: { Sheet: Gedcom, icon: 'upload', uses: ['gedcom'] },
    interview: { Sheet: Interview, icon: 'mic', uses: [] },
    records: { Sheet: Records, icon: 'search', uses: ['nara_catalog', 'wikitree'] },
  },
};
