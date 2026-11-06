// The notices at the bottom of the frame (docs/screens.md, "Notices"): text, Undo or
// Open, and a close button. Announced to screen readers as they appear.

import { t } from '@core/catalog.js';
import { notices, dismiss, undo } from '@core/notices.js';
import { Icon } from './Icon.jsx';

export function Notices() {
  const list = notices.value;
  return (
    <div class="notices" role="status" aria-live="polite">
      {list.map((n) => (
        <div key={n.id} class={`sy-notice${n.kind !== 'plain' ? ` sy-notice--${n.kind}` : ''}`}>
          {n.kind === 'ok' && <Icon name="check" />}
          {(n.kind === 'warn' || n.kind === 'danger') && <Icon name="warn" class="sy-notice__shape" />}
          <span class="sy-notice__text body">{n.text}</span>
          {n.undo && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => undo(n.id)}><Icon name="undo" />{t('notice.undo')}</button>}
          {n.action && <button class="sy-btn sy-btn--primary label" type="button" onClick={() => { n.action?.run(); dismiss(n.id); }}>{n.action.label}</button>}
          {n.href && <a class="sy-btn sy-btn--quiet label" href={n.href} onClick={() => dismiss(n.id)}>{n.hrefLabel ?? t('notice.open')}</a>}
          <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('notice.close')} onClick={() => dismiss(n.id)}><Icon name="close" /></button>
        </div>
      ))}
    </div>
  );
}
