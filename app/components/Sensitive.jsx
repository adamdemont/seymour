// What its author marked sensitive (0.7.13), blurred until tapped when Sensitive content
// is on Blur: the picture behind a frosted cover saying so, and a Show button; once shown,
// a Hide again button puts the cover back. On Show it's drawn as it is (items marked
// sensitive aren't added at all on Hide, core/checker.js).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { setting } from '@core/settings.js';

/** @param {{ on: boolean, children: any, class?: string }} props */
export function Sensitive({ on, children, class: cls = '' }) {
  const [shown, setShown] = useState(false);
  if (!on || setting('sensitive') === 'show') return children;
  return (
    <div class={`sensitive${shown ? ' is-shown' : ''} ${cls}`.trim()}>
      <div class="sensitive__inner" aria-hidden={shown ? undefined : 'true'} inert={shown ? undefined : true}>{children}</div>
      {shown
        ? <button class="sy-btn sy-btn--quiet caption sensitive__hide" type="button" onClick={() => setShown(false)}>{t('sensitive.hide')}</button>
        : (
          <div class="sensitive__cover">
            <span class="label">{t('sensitive.label')}</span>
            <button class="sy-btn label" type="button" onClick={() => setShown(true)}>{t('sensitive.show')}</button>
          </div>
        )}
    </div>
  );
}
