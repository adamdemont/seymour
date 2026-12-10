// Send feedback and usage counts (beta, December 2026), passed on and never kept.
//
// Feedback (POST /api/feedback): a tester's note, with the details and screenshot they chose
// to send, goes on as one email to Seymour's own inbox (help@seymourfeeds.com) through Cloudflare
// Email Sending's send_email binding (FEEDBACK_EMAIL), then is gone from here. Until that binding and
// FEEDBACK_TO (the verified address it goes to) are set, /api/config says feedback isn't
// ready and the app starts an email from the person's own email app instead.
//
// Usage counts (POST /api/usage): one report per device per day it was used, only from
// devices whose person turned Send usage counts on (Settings, Privacy). Written as one data
// point to Workers Analytics Engine (the USAGE binding), which keeps it three months and only
// ever answers in totals. Nothing that could tell two devices or two people apart goes in:
// no device number, no network address, no time of day. Until the binding is set, /api/config
// says usage isn't ready and the app neither offers the switch nor sends anything.

import { cleanFeedback, cleanUsage } from '../../core/feedback-check.js';

export const feedbackReady = (env) => Boolean(env.FEEDBACK_EMAIL && env.FEEDBACK_TO);
export const usageReady = (env) => Boolean(env.USAGE?.writeDataPoint);

const MAX_FEEDBACK = 2_100_000; // the note, the details and a 1.5 MB picture, as JSON
const MAX_USAGE = 4096;

const answer = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const refuse = (status, error, description) => answer({ error, error_description: description }, status);

/** The body as JSON, read no further than max bytes. @returns {Promise<any>} */
async function readJson(request, max) {
  if (Number(request.headers.get('content-length') || 0) > max) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return undefined;
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { reader.cancel().catch(() => {}); return undefined; }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(all)); } catch { return null; }
}

// Cloudflare's EmailMessage, from its own module, which only exists on Cloudflare; the
// tests put a stand-in here.
let makeMessage = async (from, to, raw) => {
  const { EmailMessage } = await import('cloudflare:email');
  return new EmailMessage(from, to, raw);
};
/** For the tests. */
export const setMessageMaker = (f) => { makeMessage = f; };

/** A header's words, encoded when they aren't plain ASCII, on one line. */
const headerWords = (s) => {
  const one = String(s).replace(/[\r\n]+/g, ' ');
  return /^[\x20-\x7e]*$/.test(one) ? one : `=?UTF-8?B?${base64(new TextEncoder().encode(one))}?=`;
};
const base64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const wrap = (b64) => b64.replace(/.{1,76}/g, '$&\r\n');

/**
 * The email, as MIME: the note and the details as text, the screenshot attached.
 * @param {{ note: string, email: string, details: string[], picture: string }} f
 * @param {{ from: string, to: string, now?: Date, id?: string }} o
 */
export function feedbackEmail(f, { from, to, now = new Date(), id = crypto.randomUUID() }) {
  const first = f.note.split('\n')[0].slice(0, 60);
  const text = [f.note, '', f.email ? `Reply to: ${f.email}` : 'No reply address given.', ...(f.details.length ? ['', '--', ...f.details] : [])].join('\r\n');
  const boundary = `seymour-${id}`;
  const head = [
    `From: Seymour feedback <${from}>`,
    `To: <${to}>`,
    ...(f.email ? [`Reply-To: <${f.email}>`] : []),
    `Subject: ${headerWords(`Seymour feedback: ${first}`)}`,
    `Date: ${now.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${id}@${from.split('@')[1]}>`,
    'MIME-Version: 1.0',
  ];
  const textPart = ['Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', wrap(base64(new TextEncoder().encode(text)))].join('\r\n');
  if (!f.picture) return [...head, textPart].join('\r\n');
  const [, kind, data] = /** @type {RegExpMatchArray} */ (f.picture.match(/^data:image\/(\w+);base64,(.*)$/));
  const ext = kind === 'jpeg' ? 'jpg' : kind;
  return [
    ...head,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    textPart,
    `--${boundary}`,
    `Content-Type: image/${kind}; name="screenshot.${ext}"`,
    `Content-Disposition: attachment; filename="screenshot.${ext}"`,
    'Content-Transfer-Encoding: base64',
    '',
    wrap(data),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

export async function sendFeedback(request, env) {
  if (!feedbackReady(env)) return refuse(503, 'not_set_up', 'Feedback by the relay isn\'t set up. Send it by email instead.');
  const body = await readJson(request, MAX_FEEDBACK);
  if (body === undefined) return refuse(413, 'too_large', 'That\'s too large to send. Try a smaller picture.');
  const f = cleanFeedback(body);
  if (!f.ok) return refuse(400, 'invalid_request', f.why);
  const from = env.FEEDBACK_FROM || 'feedback@seymourfeeds.com';
  try {
    const raw = feedbackEmail(f, { from, to: env.FEEDBACK_TO });
    await env.FEEDBACK_EMAIL.send(await makeMessage(from, env.FEEDBACK_TO, raw));
  } catch (e) {
    console.warn('Feedback by email:', e?.message ?? String(e));
    return refuse(502, 'not_sent', 'It couldn\'t be sent just now. Send it by email instead.');
  }
  return answer({ ok: true });
}

export async function countUsage(request, env) {
  if (!usageReady(env)) return refuse(503, 'not_set_up', 'Usage counts aren\'t set up.');
  const body = await readJson(request, MAX_USAGE);
  if (body === undefined) return refuse(413, 'too_large', 'Too large.');
  const u = cleanUsage(body);
  if (!u) return refuse(400, 'invalid_request', 'That isn\'t a day\'s counts.');
  // One row per device-day: totals of rows are devices; the places, one per row in blob6,
  // are counted with LIKE. No index that tells devices apart (the day is the index).
  env.USAGE.writeDataPoint({
    indexes: [u.day],
    blobs: [u.day, u.version, u.form, u.installed ? 'installed' : 'browser', u.browser, `,${u.places.join(',')},`],
    doubles: [1, u.places.length],
  });
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}
