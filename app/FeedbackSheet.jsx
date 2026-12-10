// Send feedback (beta, December 2026): a note, an optional screenshot, and the details that
// help (the version, the browser, the screen), each shown before anything goes. Loaded the
// first time it opens (app/feedback-open.js). With the relay set up for it (/api/config,
// feedback.ready), Send passes the note on to Seymour's inbox by email and nothing is kept
// on the way (relay/src/feedback.js). Without it, or if sending fails, Send starts the same
// email in the person's own email app, and a screenshot is saved for them to attach.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { installed, FEEDBACK_ADDRESS } from '@core/feedback.js';
import { feedbackDetails, feedbackMailto } from '@core/feedback-note.js';
import { FEEDBACK_LIMITS } from '@core/feedback-check.js';
import { Icon } from './Icon.jsx';
import { feedbackOpen } from './feedback-open.js';
import { useWords } from './words.js';

export function FeedbackSheet() {
  if (!useWords('feedback') || !feedbackOpen.value) return null;
  return <Feedback screen={feedbackOpen.value.screen} />;
}

/** The longest side a screenshot is sent at, and its JPEG quality, then smaller if it's still too big. */
const SHRINK = [[1600, 0.82], [1200, 0.7], [900, 0.6]];

/**
 * A picture the person chose or pasted, as a JPEG data address small enough to send.
 * @param {Blob} file @returns {Promise<string>}
 */
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  try {
    for (const [side, quality] of SHRINK) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const g = canvas.getContext('2d');
      if (!g) break;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= FEEDBACK_LIMITS.picture) return url;
    }
  } finally { bitmap.close(); }
  throw new Error('too large');
}

/** Whether the relay passes notes on (asked once a page). @type {Promise<boolean> | null} */
let ready = null;
const relayReady = () => (ready ??= fetch('/api/config', { credentials: 'omit', headers: { accept: 'application/json' } })
  .then((r) => (r.ok ? r.json() : {})).then((/** @type {any} */ c) => Boolean(c?.feedback?.ready)).catch(() => { ready = null; return false; }));

/** @param {{ screen: string }} props */
function Feedback({ screen }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [note, setNote] = useState('');
  const [email, setEmail] = useState('');
  const [withDetails, setWithDetails] = useState(true);
  const [picture, setPicture] = useState(/** @type {string | null} */ (null));
  const [pictureNote, setPictureNote] = useState(/** @type {string | null} */ (null));
  // idle, sending, sent (by the relay), or email (in the person's own email app)
  const [state, setState] = useState(/** @type {'idle' | 'sending' | 'sent' | 'email'} */ ('idle'));
  const [why, setWhy] = useState(/** @type {string | null} */ (null));
  const [byRelay, setByRelay] = useState(false);
  const [details] = useState(() => feedbackDetails({ screen, installed: installed(), size: `${innerWidth} × ${innerHeight}` }));
  useEffect(() => { relayReady().then(setByRelay); }, []);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => { feedbackOpen.value = null; };

  const take = async (/** @type {Blob | null | undefined} */ file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setPictureNote(t('frame.fb.picture.working'));
    try { setPicture(await shrink(file)); setPictureNote(null); } catch { setPictureNote(t('frame.fb.picture.failed')); }
  };
  const onPaste = (/** @type {ClipboardEvent} */ e) => {
    const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); take(item.getAsFile()); }
  };
  const mailto = () => feedbackMailto(note, withDetails ? details : []);
  const byEmail = () => { setState('email'); location.href = mailto(); };

  const send = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!note.trim() || state === 'sending') return;
    setWhy(null);
    if (!byRelay) { byEmail(); return; }
    setState('sending');
    try {
      const r = await fetch('/api/feedback', {
        method: 'POST', credentials: 'omit',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ note, email: email.trim(), details: withDetails ? details : [], picture: picture ?? '' }),
      });
      if (r.ok) { setState('sent'); return; }
      const answer = await r.json().catch(() => ({}));
      // A note the relay turned down for itself (too long, an address that isn't one): fix and send again.
      if (r.status === 400 || r.status === 413) { setWhy(answer.error_description ?? t('frame.fb.failed')); setState('idle'); return; }
      setWhy(t(r.status === 429 ? 'frame.fb.slow' : 'frame.fb.failed'));
      setByRelay(false);
      setState('idle');
    } catch {
      setWhy(t('frame.fb.failed'));
      setByRelay(false);
      setState('idle');
    }
  };

  const long = note.length > FEEDBACK_LIMITS.note;
  return (
    <dialog ref={ref} class="fr-sheet fr-feedback" aria-labelledby="fr-fb-title" onClose={close} onCancel={close} onPaste={onPaste}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-fb-title">{t('frame.feedback.send')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {state === 'sent' ? (
          <div role="status">
            <p class="fr-sheet__lead">{t('frame.fb.sent')}</p>
            <p>{email.trim() ? t('frame.fb.sentReply') : t('frame.fb.sentNoReply')}</p>
            <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={close}>{t('frame.fb.done')}</button></div>
          </div>
        ) : state === 'email' ? (
          <div role="status">
            <p class="fr-sheet__lead">{t('frame.fb.email.lead')}</p>
            <p>{t('frame.fb.email.text', { address: FEEDBACK_ADDRESS })}</p>
            {picture && <p>{t('frame.fb.email.picture')} <a class="fr-link" href={picture} download="seymour-screenshot.jpg">{t('frame.fb.email.save')}</a></p>}
            <div class="fr-toolbar">
              <a class="fr-btn" href={mailto()}>{t('frame.fb.email.again')}</a>
              <button type="button" class="fr-btn fr-btn--primary" onClick={close}>{t('frame.fb.done')}</button>
            </div>
          </div>
        ) : (
          <form class="fr-feedback__form" onSubmit={send}>
            <p class="fr-sheet__lead">{t('frame.fb.lead')}</p>
            <label class="fr-formfield">
              <span class="fr-label">{t('frame.fb.note')}</span>
              <textarea class="fr-input fr-feedback__note" rows={6} required value={note} aria-describedby="fr-fb-note-hint" aria-invalid={long || undefined}
                onInput={(e) => setNote(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} />
              <span class="fr-hint" id="fr-fb-note-hint">{long ? t('frame.fb.tooLong', { n: FEEDBACK_LIMITS.note }) : t('frame.fb.noteHint')}</span>
            </label>
            <div class="fr-formfield">
              <span class="fr-label" id="fr-fb-picture">{t('frame.fb.picture')}</span>
              {picture ? (
                <div class="fr-feedback__picture">
                  <img src={picture} alt={t('frame.fb.picture.alt')} />
                  <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPicture(null)}>{t('frame.fb.picture.remove')}</button>
                </div>
              ) : (
                <label class="fr-btn fr-btn--quiet fr-feedback__add">
                  <Icon name="plus" />{t('frame.fb.picture.add')}
                  <input type="file" accept="image/*" class="sy-visually-hidden" aria-describedby="fr-fb-picture-hint"
                    onChange={(e) => { const i = /** @type {HTMLInputElement} */ (e.currentTarget); take(i.files?.[0]); i.value = ''; }} />
                </label>
              )}
              <span class="fr-hint" id="fr-fb-picture-hint" role={pictureNote ? 'status' : undefined}>{pictureNote ?? t('frame.fb.picture.hint')}</span>
            </div>
            {byRelay && (
              <label class="fr-formfield">
                <span class="fr-label">{t('frame.fb.reply')}</span>
                <input class="fr-input" type="email" autoComplete="email" inputMode="email" value={email} aria-describedby="fr-fb-reply-hint"
                  onInput={(e) => setEmail(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
                <span class="fr-hint" id="fr-fb-reply-hint">{t('frame.fb.replyHint')}</span>
              </label>
            )}
            <label class="fr-formfield fr-formfield--check">
              <input type="checkbox" checked={withDetails} onChange={(e) => setWithDetails(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
              <span>{t('frame.fb.details')}</span>
            </label>
            {withDetails && <ul class="fr-feedback__details fr-hint">{details.map((l) => <li key={l}>{l}</li>)}</ul>}
            {why && <p class="fr-error" role="alert">{why}</p>}
            <p class="fr-hint">{byRelay ? t('frame.fb.howRelay') : t('frame.fb.howEmail')}</p>
            <div class="fr-toolbar">
              <button type="submit" class="fr-btn fr-btn--primary" disabled={!note.trim() || long || state === 'sending'} aria-busy={state === 'sending'}>
                {byRelay ? t('frame.fb.send') : t('frame.fb.write')}
              </button>
              {/* The form is the way to reach Adam (December 10): no email or phone offered beside it. Email stays only as the fallback while the form can't deliver. */}
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
