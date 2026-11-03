// The Episode's part of the reader, beside the core's player (3.5.1, 3.5.4): Up Next, the
// chapters, and the transcript. A Podcasting 2.0 transcript is fetched the first time
// the episode opens and kept in ItemBodies.Transcript, which search already reads; each
// part shows its time, and selecting it plays from there.

import { useEffect, useState } from 'preact/hooks';
import { useComputed } from '@preact/signals';
import { t } from '../../core/catalog.js';
import { library } from '../../core/library.js';
import { setting } from '../../core/settings.js';
import { useQuery } from '../../core/use-query.js';
import { fetchText } from '../../core/fetch-text.js';
import { current, time, seek, load, resume } from '../../core/player.js';
import { clock, chapterAt } from '../../core/playback.js';
import { Icon } from '../../app/components/Icon.jsx';
import { readTranscript, toStored, fromStored } from './transcript.js';
import { chaptersOf } from './player.js';
import { enqueue, dequeue } from './upnext.js';

/** Plays the episode from a second: a seek if it's the one loaded, otherwise it loads. */
function playFrom(/** @type {string} */ key, /** @type {number} */ at) {
  if (current.value?.key === key) { seek(at); resume(); return; }
  load(key, { play: true, from: at });
}

/** One part of a transcript: its time, which plays from there, and its words. @param {{ part: import('./transcript.js').Part, now: boolean, onPlay: (at: number) => void }} props */
function TranscriptPart({ part, now, onPlay }) {
  const at = part.at;
  if (at == null) return <p class="body episode__part">{part.text}</p>;
  return (
    <p class={`body episode__part${now ? ' is-now' : ''}`}>
      <button class="sy-btn sy-btn--link meta sy-num episode__at" type="button" aria-label={t('podcasts.transcript.playFrom', { at: clock(at) })} onClick={() => onPlay(at)}>{clock(at)}</button>
      <span class="episode__text">{part.text}</span>
    </p>
  );
}

/** @param {{ item: any }} props */
export default function EpisodePart({ item }) {
  const queued = useQuery('podcasts.upNext');
  const inQueue = /** @type {any[]} */ (queued.result.value ?? []).some((r) => r.key === item.key);
  // Chapters, when the episode names a chapters file and Chapters is Show.
  const [chapters, setChapters] = useState(/** @type {import('../../core/modules.js').Chapter[]} */ ([]));
  const showChapters = setting('podcasts_chapters') !== 'hide' && !!item.chaptersUrl;
  useEffect(() => {
    let alive = true;
    setChapters([]);
    if (showChapters) chaptersOf(item.chaptersUrl).then((list) => { if (alive) setChapters(list); }).catch(() => {});
    return () => { alive = false; };
  }, [item.key, showChapters]);
  // The transcript: fetched once, then read from the library.
  const [fetching, setFetching] = useState(/** @type {'idle' | 'fetching' | 'failed'} */ ('idle'));
  const getTranscript = async () => {
    setFetching('fetching');
    try {
      const r = await fetchText(item.transcriptUrl, { accept: 'text/vtt, application/x-subrip, application/json, text/html;q=0.8, text/plain;q=0.8' });
      const kept = toStored(readTranscript(r.text, r.contentType));
      if (!kept) throw new Error('an empty transcript');
      await library.change([{ o: 'set', t: 'Items', k: item.key, v: { 'ItemBodies.Transcript': kept } }]);
      setFetching('idle');
    } catch { setFetching('failed'); }
  };
  useEffect(() => {
    setFetching('idle');
    if (item.transcriptUrl && !item.transcript) getTranscript();
  }, [item.key]);
  const parts = fromStored(item.transcript);
  // Which chapter and transcript part are playing: re-drawn only when they change.
  const here = current.value?.key === item.key;
  const nowChapter = useComputed(() => (current.value?.key === item.key ? chapterAt(chapters, time.value) : -1));
  const timed = parts.map((p) => ({ start: p.at ?? Infinity, title: '' }));
  const nowPart = useComputed(() => (current.value?.key === item.key ? chapterAt(timed, time.value) : -1));
  return (
    <div class="episode">
      <div class="episode__actions">
        <button class="sy-btn label" type="button" aria-pressed={inQueue ? 'true' : 'false'} onClick={() => (inQueue ? dequeue(item.key) : enqueue(item.key))}><Icon name="queue-add" />{inQueue ? t('podcasts.upNext.remove') : t('podcasts.upNext.add')}</button>
        {!inQueue && !here && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => enqueue(item.key, { first: true })}>{t('podcasts.upNext.playNext')}</button>}
      </div>
      {chapters.length > 0 && (
        <section class="episode__chapters" aria-labelledby="episode-chapters">
          <h2 class="label" id="episode-chapters">{t('podcasts.chapters.title', { n: chapters.length })}</h2>
          <ol class="episode__list">
            {chapters.map((c, i) => (
              <li key={`${c.start}-${i}`}>
                <button class="sy-btn sy-btn--quiet episode__line" type="button" aria-current={nowChapter.value === i ? 'true' : undefined} onClick={() => playFrom(item.key, c.start)}>
                  <span class="meta sy-num episode__at">{clock(c.start)}</span><span class="body episode__text">{c.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
      {item.transcriptUrl && (
        <section class="episode__transcript" aria-labelledby="episode-transcript">
          <h2 class="label" id="episode-transcript">{t('podcasts.transcript.title')}</h2>
          {fetching === 'fetching' && !parts.length && <p class="meta muted" role="status">{t('podcasts.transcript.fetching')}</p>}
          {fetching === 'failed' && !parts.length && (
            <p class="meta muted" role="status">{t('podcasts.transcript.failed')} <button class="sy-btn sy-btn--link label" type="button" onClick={getTranscript}>{t('podcasts.transcript.retry')}</button></p>
          )}
          {parts.length > 0 && (
            <div class="episode__parts">
              {parts.map((p, i) => <TranscriptPart key={i} part={p} now={nowPart.value === i} onPlay={(at) => playFrom(item.key, at)} />)}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
