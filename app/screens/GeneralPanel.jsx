// General settings' own panel (docs/screens.md, "Settings"): how dates, times and numbers
// look with the formats chosen above (0.12.2), then Use recommended settings and Reset to
// defaults (0.10.4), each asking first and with Undo. Loaded when General first opens.

import { useState } from 'preact/hooks';
import { t, num, firstDayOfWeek } from '@core/catalog.js';
import { exact } from '@core/time.js';
import { definition } from '@core/settings.js';
import { formatsChanged } from '@core/language.js';
import { pending, putBack } from '@core/defaults.js';
import { ask } from '@core/dialog.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';

/** The names of the settings about to change, the first few, for the question. */
function named(/** @type {{ key: string }[]} */ list) {
  const names = list.slice(0, 4).map((o) => (definition(o.key)?.hidden ? t('general.arranged') : t(`settings.${o.key}`)));
  const unique = [...new Set(names)];
  return list.length > 4 ? t('general.andMore', { names: unique.join(', '), n: list.length - 4 }) : unique.join(', ');
}

export default function GeneralPanel() {
  void formatsChanged.value;
  const [busy, setBusy] = useState(false);
  /** @param {'recommended' | 'defaults'} scope */
  async function run(scope) {
    setBusy(true);
    try {
      const list = await pending(scope);
      if (!list.length) { notify(t(`general.${scope}.none`), { kind: 'ok' }); return; }
      const yes = await ask({ title: t(`general.${scope}.title`), text: t(`general.${scope}.confirm`, { n: list.length, names: named(list) }), yes: t(`general.${scope}.yes`), danger: scope === 'defaults' });
      if (!yes) return;
      const done = await putBack(scope);
      notify(t(`general.${scope}.done`, { n: done.changed.length }), { kind: 'ok', undo: done.undo });
    } finally { setBusy(false); }
  }
  const sample = Date.UTC(2026, 10, 5, 20, 30);
  return (
    <section class="data general" aria-labelledby="general-formats">
      <h2 class="section-title" id="general-formats">{t('general.looks')}</h2>
      <div class="sy-panel storage__meter">
        <p class="body general__sample">{t('general.sample', { date: exact(sample), number: num(1234567.5), first: t(`dashboard.weekday.${firstDayOfWeek() % 7}`) })}</p>
        <p class="caption muted">{t('general.translated')}</p>
      </div>
      <h2 class="section-title" id="general-recommended">{t('general.recommended.heading')}</h2>
      <div class="sy-panel storage__meter">
        <p class="body">{t('general.recommended.text')}</p>
        <div class="add__actions">
          <button class="sy-btn sy-btn--primary label" type="button" disabled={busy} onClick={() => run('recommended')}><Icon name="check" />{t('general.recommended.button')}</button>
        </div>
        <p class="body">{t('general.defaults.text')}</p>
        <div class="add__actions">
          <button class="sy-btn sy-btn--danger label" type="button" disabled={busy} onClick={() => run('defaults')}><Icon name="refresh" />{t('general.defaults.button')}</button>
        </div>
      </div>
    </section>
  );
}
