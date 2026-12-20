// Demo mode's banner (app/demo-mode.js, docs/demo.md): on every screen while the demo library is
// open, saying so plainly, with Leave demo and Start over. While the sample rows are being written it
// says how far along that is.

import { t } from '@core/catalog.js';
import { DEMO, demoFilling, setDemo } from './demo-mode.js';
import { ConfirmButton } from './ui.jsx';
import { say } from './toast.jsx';
import './demo-banner.css';

export function DemoBanner() {
  if (!DEMO) return null;
  const filling = demoFilling.value;
  return (
    <div class="fr-demo" role="region" aria-label={t('frame.demo.settingsTitle')}>
      <p class="fr-demo__text" role="status">
        <strong>{t('frame.demo.settingsTitle')}</strong>{' '}
        {filling ? t('frame.demo.filling', { n: Math.min(99, Math.round((filling.done / Math.max(1, filling.total)) * 100)) }) : t('frame.demo.banner')}
      </p>
      <div class="fr-demo__actions">
        {!filling && (
          <ConfirmButton label={t('frame.demo.reset')} confirm={t('frame.demo.reset')} class="fr-btn--quiet"
            onConfirm={() => { import('./demo/fill.js').then((m) => m.resetDemo()).then(() => say(t('frame.demo.resetDone'))).catch(() => {}); }} />
        )}
        <button type="button" class="fr-btn fr-btn--primary" onClick={() => setDemo(false)}>{t('frame.demo.leave')}</button>
      </div>
    </div>
  );
}

/** Settings > Help: Demo mode on or off. */
export function DemoCard() {
  return (
    <section class="fr-setcard" aria-labelledby="group-demo">
      <h2 class="fr-setcard__title" id="group-demo">{t('frame.demo.settingsTitle')}</h2>
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <span class="fr-setrow__label">{t(DEMO ? 'frame.demo.settingsOn' : 'frame.demo.tryTitle')}</span>
          <p class="fr-setrow__help">{t('frame.demo.settingsAbout')}</p>
        </div>
        <button type="button" class={`fr-btn ${DEMO ? '' : 'fr-btn--primary'}`} onClick={() => setDemo(!DEMO, DEMO ? '/settings/help' : '/home')}>{t(DEMO ? 'frame.demo.leave' : 'frame.demo.try')}</button>
      </div>
    </section>
  );
}

/** Setup's first screen: look around with sample data first. */
export function DemoTry() {
  if (DEMO) return null;
  return <button type="button" class="fr-btn" onClick={() => setDemo(true)}>{t('frame.demo.try')}</button>;
}
