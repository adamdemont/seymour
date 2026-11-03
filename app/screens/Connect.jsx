// /connect/done: where a cloud provider's sign-in page sends the person back
// (sync/cloud/signin.js). It finishes the sign-in, connects to the library there, says
// how it went, and goes back to Settings → Sync and data. The code was taken out of the
// address bar as Seymour started (app/main.jsx).

import { useEffect } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { notify } from '@core/notices.js';
import { navigate } from '@core/router.js';
import { finishConnecting } from '@core/sync.js';
import { syncProblem } from './Data.jsx';

export function ConnectScreen() {
  useEffect(() => {
    finishConnecting().then((r) => {
      const provider = t(`data.sync.cloud.${r.kind}`);
      if (r.connected) notify(t('connect.done', { provider, library: r.library ?? '' }), { kind: 'ok' });
      else notify(syncProblem(r.error?.code ?? 'unreachable', r.error?.detail ?? '', provider), { kind: 'warn' });
    }, (/** @type {any} */ e) => {
      const provider = e?.kind ? t(`data.sync.cloud.${e.kind}`) : t('connect.yourStorage');
      notify(t(`connect.refused.${e?.name === 'SignInRefused' ? e.code : 'failed'}`, { provider, detail: String(e?.detail ?? e?.message ?? '') }), { kind: 'warn' });
    }).finally(() => navigate('/settings/data', { replace: true }));
  }, []);
  return (
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar"><h1 class="screen-title toolbar__title" id="screen-title">{t('connect.title')}</h1></div>
      <p class="body connect__working" role="status">{t('connect.working')}</p>
    </main>
  );
}
