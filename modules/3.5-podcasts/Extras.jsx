// The full player's own controls in the docked bar (3.5.4): the sleep timer, and Up Next,
// which opens a panel listing the queue with Play, Move up, Move down and Remove, all by
// keyboard. Escape closes the panel and puts focus back on its button.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { useQuery } from '../../core/use-query.js';
import { load } from '../../core/player.js';
import { Icon } from '../../app/components/Icon.jsx';
import { sleep, setSleep } from './sleep.js';
import { move, dequeue } from './upnext.js';

const MINUTES = ['15', '30', '45', '60'];

function SleepTimer() {
  const s = sleep.value;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (s.mode !== 'minutes') return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [s.mode, s.until]);
  const left = s.mode === 'minutes' ? Math.max(1, Math.ceil((s.until - now) / 60_000)) : 0;
  return (
    <span class="sy-select player__sleep">
      <select class="label" aria-label={t('podcasts.sleep.label')} title={t('podcasts.sleep.label')} value={s.mode === 'minutes' ? 'running' : s.mode} onChange={(e) => setSleep(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        <option value="off">{t('podcasts.sleep.off')}</option>
        {s.mode === 'minutes' && <option value="running">{t('podcasts.sleep.left', { n: left })}</option>}
        {MINUTES.map((m) => <option key={m} value={m}>{t('podcasts.sleep.minutes', { n: Number(m) })}</option>)}
        <option value="end">{t('podcasts.sleep.end')}</option>
      </select>
      <Icon name="down" />
    </span>
  );
}

/** @param {{ item: any }} props */
export function Extras({ item }) {
  const q = useQuery('podcasts.upNext');
  const rows = /** @type {any[]} */ (q.result.value ?? []).filter((r) => r.key !== item?.key);
  const [open, setOpen] = useState(false);
  const button = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const shut = () => { setOpen(false); button.current?.focus(); };
  return (
    <>
      <SleepTimer />
      <span class="upnext" onKeyDown={(e) => { if (open && e.key === 'Escape') { e.stopPropagation(); shut(); } }}>
        <button ref={button} class="sy-btn sy-btn--quiet label" type="button" aria-expanded={open ? 'true' : 'false'} aria-controls="upnext-panel" onClick={() => setOpen(!open)}>
          <Icon name="up-next" />{rows.length ? t('podcasts.upNext.button', { n: rows.length }) : t('podcasts.upNext.title')}
        </button>
        {open && (
          <div class="upnext__panel sy-panel" id="upnext-panel" role="region" aria-label={t('podcasts.upNext.title')}>
            <div class="upnext__head">
              <h2 class="label">{t('podcasts.upNext.title')}</h2>
              <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('podcasts.upNext.close')} title={t('podcasts.upNext.close')} onClick={shut}><Icon name="close" /></button>
            </div>
            {rows.length === 0 ? <p class="caption muted">{t('podcasts.upNext.empty')}</p> : (
              <ol class="upnext__list">
                {rows.map((r, i) => (
                  <li key={r.key} class="upnext__row">
                    <span class="upnext__about">
                      <span class="label upnext__name">{r.name}</span>
                      {r.feedName && <span class="caption muted">{r.feedName}</span>}
                    </span>
                    <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('podcasts.upNext.playThis', { name: r.name })} title={t('podcasts.upNext.playThis', { name: r.name })} onClick={() => load(r.key, { play: true })}><Icon name="play" /></button>
                    <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('podcasts.upNext.up', { name: r.name })} title={t('podcasts.upNext.up', { name: r.name })} disabled={i === 0} onClick={() => move(r.key, -1)}><Icon name="up" /></button>
                    <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('podcasts.upNext.down', { name: r.name })} title={t('podcasts.upNext.down', { name: r.name })} disabled={i === rows.length - 1} onClick={() => move(r.key, 1)}><Icon name="down" /></button>
                    <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('podcasts.upNext.take', { name: r.name })} title={t('podcasts.upNext.take', { name: r.name })} onClick={() => dequeue(r.key)}><Icon name="close" /></button>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </span>
    </>
  );
}
