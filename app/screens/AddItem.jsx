// Add → An item (0.4.19): a page that isn't from a feed, saved with Fill from the page.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate, route } from '@core/router.js';
import { completeAddress } from '@core/addresses.js';
import { fillFromPage, addItemByHand } from '@core/items-by-hand.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';
import { CategoryPicker } from '../components/Filing.jsx';

export function AddItemPanel() {
  const [url, setUrl] = useState(route.value.query.get('url') ?? '');
  const [title, setTitle] = useState(route.value.query.get('title') ?? '');
  const [summary, setSummary] = useState(route.value.query.get('text') ?? '');
  const [author, setAuthor] = useState('');
  const [image, setImage] = useState(/** @type {string | null} */ (null));
  const [category, setCategory] = useState(/** @type {string | null} */ (null));
  const [later, setLater] = useState(true);
  const [state, setState] = useState(/** @type {'idle' | 'filling' | 'saving' | 'nothing'} */ ('idle'));

  async function fill() {
    const address = completeAddress(url);
    if (!address) return;
    setState('filling');
    const info = await fillFromPage(address);
    setState(info ? 'idle' : 'nothing');
    if (!info) return;
    if (info.title && !title.trim()) setTitle(info.title);
    if (info.description && !summary.trim()) setSummary(info.description);
    if (info.author && !author.trim()) setAuthor(info.author);
    if (info.image) setImage(info.image);
    if (info.feed) notify(t('addItem.isFeed'), { kind: 'warn', href: `/add?url=${encodeURIComponent(address)}`, hrefLabel: t('addItem.subscribeInstead') });
  }
  async function save(/** @type {Event} */ e) {
    e.preventDefault();
    if (!title.trim()) return;
    setState('saving');
    const address = url.trim() ? completeAddress(url) : null;
    const key = await addItemByHand({ url: address, title, summary: summary.trim() ? `<p>${summary.trim().replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c)}</p>` : null, author: author.trim() || null, image, categoryKey: category, saveForLater: later });
    notify(t('addItem.saved', { name: title.trim() }), { kind: 'ok', href: `/items/${later ? 'saved' : 'all'}/${encodeURIComponent(key)}` });
    navigate(route.value.query.get('back') ?? `/items/${later ? 'saved' : 'all'}`);
  }
  return (
    <form class="add__form add__item" onSubmit={save}>
      <label class="label" for="item-url">{t('addItem.url')}</label>
      <div class="add__row">
        <input id="item-url" class="sy-input body add__input" type="text" inputMode="url" autoComplete="off" spellcheck={false} value={url} onInput={(e) => setUrl(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button class="sy-btn label" type="button" disabled={state === 'filling' || !completeAddress(url)} onClick={fill}><Icon name="download" />{state === 'filling' ? t('addItem.filling') : t('addItem.fill')}</button>
      </div>
      {state === 'nothing' && <p class="caption muted">{t('addItem.nothing')}</p>}
      <label class="label" for="item-title">{t('addItem.title')}</label>
      <input id="item-title" class="sy-input body add__input" type="text" required value={title} onInput={(e) => setTitle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      <label class="label" for="item-summary">{t('addItem.summary')}</label>
      <textarea id="item-summary" class="sy-input body add__textarea" rows={4} value={summary} onInput={(e) => setSummary(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} />
      <label class="label" for="item-author">{t('addItem.author')}</label>
      <input id="item-author" class="sy-input body add__input" type="text" value={author} onInput={(e) => setAuthor(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      <span class="label">{t('filing.level.Category')}</span>
      <CategoryPicker id="item-filing" value={category} onChange={setCategory} />
      <label class="sy-check body"><input type="checkbox" checked={later} onChange={(e) => setLater(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>{t('addItem.later')}</label>
      <div class="add__actions">
        <button class="sy-btn sy-btn--primary label" type="submit" disabled={state === 'saving' || !title.trim()}><Icon name="plus" />{t('addItem.save')}</button>
      </div>
    </form>
  );
}
