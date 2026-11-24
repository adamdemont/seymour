// A category, a tag, or Unfiled (screens.md, The navigation panel: choosing one "opens a
// table of everything filed under it across every section, with a section filter at the
// top"). Until the review of November 20 these addresses said "still being built", though
// the panel's Taxonomy tab, Home's By category and Search all lead here. Each section's
// count opens that section kept to the category; the list below is everything filed there,
// newest first, a section at a time or all together.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { useQuery } from '../library.js';
import { route, href } from '../router.js';
import { contentOrder } from '../sections.js';
import { pref } from '../prefs.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { menuOf, openPanelMenu } from '../panel-menu.js';
import { itemPath } from './Saved.jsx';

const MORE = 50;

/** Which place this address names: a category or a tag by its key, or Unfiled. */
function place() {
  const r = route.value;
  if (r.screen === 'tag') return { kind: 'tag', key: r.params.tag ?? '' };
  if (r.screen === 'unfiled') return { kind: 'unfiled', key: '' };
  return { kind: 'category', key: r.params.cat ?? '' };
}

export function TaxonomyScreen() {
  const { kind, key } = place();
  const [section, setSection] = useState('');
  const [limit, setLimit] = useState(MORE);
  const named = /** @type {{ name: string } | null | undefined} */ (useQuery(kind === 'tag' ? 'taxonomy.tag' : 'taxonomy.category', { key }).result.value);
  const sections = /** @type {{ section: string, items: number, unread: number }[]} */ (useQuery('taxonomy.sections', { kind, key }).result.value ?? []);
  const got = /** @type {any[] | undefined} */ (useQuery('taxonomy.items', { kind, key, section: section || null, limit }).result.value);
  const rows = got ?? [];
  const order = contentOrder(pref('panel.sectionOrder'));
  const bySection = new Map(sections.map((s) => [s.section, s]));
  const shown = order.filter((id) => bySection.has(id));
  const total = sections.reduce((n, s) => n + s.items, 0);
  const unread = sections.reduce((n, s) => n + s.unread, 0);
  const title = kind === 'unfiled' ? t('frame.taxonomy.unfiled') : kind === 'tag' ? `#${named?.name ?? key}` : named?.name ?? t('frame.screen.category');
  const gone = kind !== 'unfiled' && named === null;
  const pick = (/** @type {string} */ id) => { setSection(id); setLimit(MORE); };
  const more = rows.length === limit && limit < 1000;
  return (
    <div class="fr-screen fr-taxonomy">
      <ScreenHead title={title} sub={gone ? undefined : t('frame.taxonomy.sub', { n: total, unread })}
        actions={kind !== 'unfiled' && !gone ? (
          // The same menu as the panel's (round 18): rename, a new subcategory, mark read, move to the Trash.
          <button type="button" class="fr-btn" {...menuOf({ kind: /** @type {'category' | 'tag'} */ (kind), key })} aria-haspopup="menu"
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); openPanelMenu(e.currentTarget, r.left, r.bottom + 4); }}>
            <Icon name="more" />{t('frame.taxonomy.menu')}
          </button>
        ) : undefined} />
      {gone ? <Empty title={t('frame.taxonomy.gone')} text={t('frame.taxonomy.goneText')} /> : (
        <>
          {shown.length > 0 && (
            <ul class="fr-taxonomy__sections" aria-label={t('frame.taxonomy.bySection')}>
              {shown.map((id) => {
                const s = /** @type {{ items: number, unread: number }} */ (bySection.get(id));
                return (
                  <li key={id} class="fr-taxonomy__section">
                    <span class="fr-taxonomy__name">{t(`frame.section.${id}`)}</span>
                    <span class="fr-taxonomy__count">{t('frame.taxonomy.counts', { n: s.items, unread: s.unread })}</span>
                    {kind === 'category'
                      ? <a class="fr-link" href={href(`/${id}?cat=${encodeURIComponent(key)}`)}>{t('frame.taxonomy.openIn', { section: t(`frame.section.${id}`) })}</a>
                      : <button type="button" class="fr-link" onClick={() => pick(id)}>{t('frame.taxonomy.show', { section: t(`frame.section.${id}`) })}</button>}
                  </li>
                );
              })}
            </ul>
          )}
          {shown.length > 1 && (
            <div class="fr-chips" role="group" aria-label={t('frame.taxonomy.showOnly')}>
              <button type="button" class={`fr-chip ${section ? '' : 'is-on'}`} aria-pressed={!section} onClick={() => pick('')}>{t('frame.taxonomy.everything')}</button>
              {shown.map((id) => (
                <button key={id} type="button" class={`fr-chip ${section === id ? 'is-on' : ''}`} aria-pressed={section === id} onClick={() => pick(id)}>{t(`frame.section.${id}`)}</button>
              ))}
            </div>
          )}
          {got !== undefined && !rows.length ? (
            <Empty title={t('frame.taxonomy.empty')} text={t(kind === 'tag' ? 'frame.taxonomy.noneTag' : kind === 'unfiled' ? 'frame.taxonomy.noneUnfiled' : 'frame.taxonomy.noneCategory')} />
          ) : (
            <ul class="fr-rows" aria-label={title}>
              {rows.map((r) => (
                <li key={r.key} class={`fr-rows__row ${r.unread ? 'is-unread' : ''}`}>
                  <div class="fr-rows__body">
                    <a class="fr-rows__title" href={href(itemPath(r))}>{r.title || t('frame.trash.untitled')}</a>
                    <p class="fr-rows__meta">{[t(`frame.section.${r.section}`), r.sourceName, r.at ? when(r.at) : null].filter(Boolean).join(' · ')}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {more && (
            <button type="button" class="fr-btn fr-more-btn" onClick={() => setLimit(limit + MORE)}>{t('frame.taxonomy.more')}</button>
          )}
        </>
      )}
    </div>
  );
}
