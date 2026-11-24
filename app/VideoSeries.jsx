// A video's series (11.5.2; core/series.js): when its title names a part and its channel has
// other parts, the parts in order, with Watch in order, which puts the unwatched parts after
// this one at the end of Up next, in their order.

import { t } from '@core/catalog.js';
import { seriesWith } from '@core/series.js';
import { useQuery } from './library.js';
import { href } from './router.js';
import { enqueue } from './player.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';

/** @param {{ v: { key: string, title: string, publishedAt: number, sourceKey?: string | null } }} props */
export function VideoSeries({ v }) {
  const all = /** @type {any[]} */ (useQuery('videos.ofChannel', { key: v.sourceKey ?? '' }).result.value ?? []);
  const parts = v.sourceKey ? seriesWith(v, all) : null;
  if (!parts) return null;
  const at = parts.findIndex((p) => p.key === v.key);
  const after = parts.slice(at + 1).filter((p) => !p.readAt && !p.queued);
  const inOrder = async () => {
    for (const p of after) await enqueue(p.key);
    say(t('frame.series.queued', { n: after.length }));
  };
  return (
    <section class="fr-series" aria-labelledby="fr-series-title">
      <div class="fr-series__head">
        <h2 class="fr-label" id="fr-series-title">{t('frame.series.title', { n: parts[at]?.n ?? 0, of: parts.length })}</h2>
        {after.length > 0 && <button type="button" class="fr-btn fr-btn--quiet" onClick={inOrder}><Icon name="play" />{t('frame.series.inOrder', { n: after.length })}</button>}
      </div>
      <ol class="fr-series__list">
        {parts.map((p) => (
          <li key={p.key} class={`${p.key === v.key ? 'is-now' : ''} ${p.readAt ? 'is-read' : ''}`} aria-current={p.key === v.key ? 'true' : undefined}>
            <span class="fr-num fr-series__n">{t('frame.series.part', { n: p.n })}</span>
            {p.key === v.key ? <span>{p.title}</span> : <a href={href(`/videos/item/${encodeURIComponent(p.key)}`)}>{p.title}</a>}
            {p.readAt ? <span class="fr-hint">{t('frame.series.watched')}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
