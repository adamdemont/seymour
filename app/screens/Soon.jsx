// A screen that comes in a later release says so, instead of showing nothing.

import { t } from '@core/catalog.js';
import { EmptyState } from '../components/EmptyState.jsx';

/** @param {{ icon: string, name: string, release: string }} props */
export function SoonScreen({ icon, name, release }) {
  return (
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar"><h1 class="screen-title toolbar__title" id="screen-title">{name}</h1></div>
      <EmptyState icon={icon} title={t('soon.title', { name })} text={t('soon.text', { release })} actions={<a class="sy-btn label" href="/items/unread">{t('items.title')}</a>} />
    </main>
  );
}
