import { fetchOne, fetchBatch } from './feeds.js';
import { podcastIndexSearch, podcastIndexReady, ownSignature } from './podcast-index.js';
import { youtube, youtubeReady, youtubeRoute, youtubeQuotaUntil } from './youtube.js';
import { ajay, ajayRoute } from './ajay.js';
import { marginaliaSearch, marginaliaReady } from './marginalia.js';
import { placesSearch, placesLocate, placesFind, placesOfficials, placesAbout } from './places.js';
import { weatherForecast, weatherAlerts } from './weather.js';
import { jobsBoard } from './jobs.js';
import { remoteJobs } from './remote-jobs.js';
import { travelStatus } from './travel-status.js';
import { titles, titlesRoute } from './titles.js';
import { recalls, recallsRoute } from './recalls.js';
import { keyed, keyedReady, keyedRoute } from './keyed.js';
import { openData, openReady, openRoute } from './open-data.js';
import { pausedServices } from './paused.js';
import { sendFeedback, countUsage, feedbackReady, usageReady } from './feedback.js';
import { headersFor, HTTPS_ONLY } from '../../security/csp.js';
import { SCREENS } from './screens.js';
import { frontIsWelcome, welcomeFront } from './front.js';

// Seymour's relay (Cloudflare Worker).
//
// During Phase 1 this Worker serves the spikes as static files and answers /api/*.
// It stores nothing about anyone: no accounts, no logs of requests, no tokens. Spike 2
// added the sign-in helper below; spike 3 adds fetching feeds and pages (feeds.js).
//
// Sign-in helper: Google and Microsoft only hand out long-lived sign-ins to apps
// that can prove who they are with a secret, and a secret can't be kept inside a web
// page. So the page signs the person in directly with the provider, then passes the
// one-time code (or a later refresh) through here; the relay adds Seymour's secret,
// forwards the request to the provider, and hands the answer straight back. Files never
// pass through the relay; the app talks to Google Drive, Dropbox and OneDrive
// directly (sync/cloud/).

const PROVIDERS = {
  google: {
    tokenUrl: 'https://oauth2.googleapis.com/token',
    clientId: (env) => env.GOOGLE_CLIENT_ID,
    secret: (env) => env.GOOGLE_CLIENT_SECRET,
  },
  microsoft: {
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    clientId: (env) => env.MICROSOFT_CLIENT_ID,
    secret: (env) => env.MICROSOFT_CLIENT_SECRET,
    // Microsoft wants the scopes repeated on every token request, and a refresh may only
    // ask for scopes the person agreed to. So the page sends back the ones it was given,
    // checked against this list.
    scope: 'https://graph.microsoft.com/Files.ReadWrite.AppFolder https://graph.microsoft.com/User.Read offline_access',
    allowedScopes: ['https://graph.microsoft.com/Files.ReadWrite.AppFolder', 'https://graph.microsoft.com/User.Read', 'offline_access', 'openid', 'profile', 'email'],
    // For refreshes that don't say: the one scope every Seymour sign-in has.
    refreshScope: 'https://graph.microsoft.com/Files.ReadWrite.AppFolder offline_access',
  },
};

const MAX_BODY = 8 * 1024;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  },
});

const fail = (status, error, description) => json({ error, error_description: description }, status);

// The page and the relay share an origin, so a browser request from anywhere else is
// refused. (Native apps get their own origins in Phase 3.)
function allowedOrigins(env, url) {
  const extra = (env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
  return new Set([url.origin, ...extra]);
}

// Which of Seymour's own keys for outside services are set (docs/api-access.md): only
// whether each is there, never its value.
const KEYS = {
  youtube: ['YOUTUBE_API_KEY'],
  podcastIndex: ['PODCASTINDEX_KEY', 'PODCASTINDEX_SECRET'],
  stackExchange: ['STACKEXCHANGE_KEY'],
  marginalia: ['MARGINALIA_API_KEY'],
};
const keysSet = (env) => Object.fromEntries(Object.entries(KEYS).map(([name, vars]) => [name, vars.every((v) => Boolean(env[v]))]));

function publicConfig(env) {
  return {
    // The client id alone: the Drive folder picker (and the API key and project number it
    // needed) was dropped (docs/security.md).
    google: env.GOOGLE_CLIENT_ID ? {
      clientId: env.GOOGLE_CLIENT_ID,
      ready: Boolean(env.GOOGLE_CLIENT_SECRET),
    } : null,
    microsoft: env.MICROSOFT_CLIENT_ID ? {
      clientId: env.MICROSOFT_CLIENT_ID,
      ready: Boolean(env.MICROSOFT_CLIENT_SECRET),
    } : null,
    dropbox: env.DROPBOX_APP_KEY ? { appKey: env.DROPBOX_APP_KEY, ready: true } : null,
    // Keyed services the app may call (/api/svc/...): whether Seymour's key is set, never the key.
    podcastIndex: { ready: podcastIndexReady(env) },
    marginalia: { ready: marginaliaReady(env) },
    // OpenStreetMap's place search needs no key.
    places: { ready: true },
    // MET Norway's forecasts need no key either (7.2.8).
    weather: { ready: true },
    // Company job boards (Greenhouse, Lever, Ashby) and remote job boards (Remotive, Remote OK, Jobicy, Himalayas, Arbeitnow) need no key either (Jobs, December 11 and 16).
    jobs: { ready: true },
    youtube: { ready: youtubeReady(env) },
    // Movies and television (TVmaze and Wikidata) need no key either (Watchlist, December 15).
    titles: { ready: true },
    // Recalls from NHTSA and CPSC need no key either (Recalls, December 16).
    recalls: { ready: true },
    // Open government data for the in-depth tools: FMCSA, PVWatts, NASA FIRMS and NPS need a free key each; CISA's KEV needs none (December 19).
    open: openReady(env),
    // The new app's keyed public data (relay/src/keyed.js).
    keyed: keyedReady(env),
    // Services paused for everyone (0.11.3): those the owner named in PAUSED_SERVICES, and
    // YouTube while this copy of the Worker knows Seymour's units are used up for the day.
    paused: pausedNow(env),
    // Send feedback through the relay, by email (relay/src/feedback.js); otherwise from the person's own email app.
    feedback: { ready: feedbackReady(env) },
    // Usage counts (relay/src/feedback.js): only with the Analytics Engine binding; until then the app never offers them.
    usage: { ready: usageReady(env) },
  };
}

/** @returns {Record<string, { state: string, until: number | null }>} */
function pausedNow(env) {
  const paused = pausedServices(env);
  const quota = youtubeQuotaUntil();
  if (quota && !paused.youtube) paused.youtube = { state: 'limit', until: quota };
  return paused;
}

// A route for a paused service answers `paused` before anything is asked, so even a copy
// of Seymour that hasn't heard yet stops. Over the limit, your own key still goes through.
function pausedAnswer(env, service, ownKey) {
  const p = pausedNow(env)[service];
  if (!p || (p.state === 'limit' && ownKey)) return null;
  return json({ error: 'paused', error_description: 'Seymour has paused this service for now.', service, state: p.state, until: p.until }, 503);
}

async function token(request, env, url) {
  const origin = request.headers.get('origin');
  if (!origin || !allowedOrigins(env, url).has(origin)) {
    return fail(403, 'origin_not_allowed', 'Requests must come from the Seymour app.');
  }
  if (!(request.headers.get('content-type') || '').startsWith('application/json')) {
    return fail(415, 'invalid_request', 'Send JSON.');
  }
  // Refused by its stated size before anything is read, then by what actually came.
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return fail(413, 'invalid_request', 'Request too large.');
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, 'invalid_request', 'Request too large.');
  let body;
  try { body = JSON.parse(text); } catch { return fail(400, 'invalid_request', 'Request is not valid JSON.'); }

  const provider = body && Object.hasOwn(PROVIDERS, body.provider) ? PROVIDERS[body.provider] : null;
  if (!provider) return fail(400, 'invalid_request', 'Unknown provider.');
  const clientId = provider.clientId(env);
  const secret = provider.secret(env);
  if (!clientId || !secret) return fail(503, 'not_configured', `Sign-in with ${body.provider} isn't set up on this relay yet.`);

  const form = new URLSearchParams({ client_id: clientId, client_secret: secret });
  if (body.grant_type === 'authorization_code') {
    const { code, code_verifier: verifier, redirect_uri: redirect } = body;
    const pkce = provider.pkce !== false;
    if (typeof code !== 'string' || typeof redirect !== 'string' || (pkce && typeof verifier !== 'string')) {
      return fail(400, 'invalid_request', `Missing code${pkce ? ', code_verifier' : ''} or redirect_uri.`);
    }
    // The code must be redeemed for the same address it was issued to, which must be ours.
    let redirectUrl;
    try { redirectUrl = new URL(redirect); } catch { return fail(400, 'invalid_request', 'Bad redirect_uri.'); }
    if (!allowedOrigins(env, url).has(redirectUrl.origin)) return fail(400, 'invalid_request', 'redirect_uri not allowed.');
    form.set('grant_type', 'authorization_code');
    form.set('code', code);
    if (pkce) {
      form.set('code_verifier', verifier);
      form.set('redirect_uri', redirect);
    }
  } else if (body.grant_type === 'refresh_token') {
    if (typeof body.refresh_token !== 'string') return fail(400, 'invalid_request', 'Missing refresh_token.');
    form.set('grant_type', 'refresh_token');
    form.set('refresh_token', body.refresh_token);
  } else {
    return fail(400, 'unsupported_grant_type', 'Use authorization_code or refresh_token.');
  }
  if (provider.scope) {
    let scope = body.grant_type === 'refresh_token' ? provider.refreshScope : provider.scope;
    if (body.grant_type === 'refresh_token' && typeof body.scope === 'string' && body.scope.trim()) {
      const asked = body.scope.trim().split(/\s+/).map((x) => (x.startsWith('https://') || provider.allowedScopes.includes(x) ? x : `https://graph.microsoft.com/${x}`));
      if (asked.some((x) => !provider.allowedScopes.includes(x))) return fail(400, 'invalid_scope', 'Scope not allowed.');
      scope = [...new Set([...asked, 'offline_access'])].join(' ');
    }
    form.set('scope', scope);
  }

  let answer;
  try {
    answer = await fetch(provider.tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: form,
    });
  } catch {
    return fail(502, 'provider_unreachable', `Couldn't reach ${body.provider}.`);
  }
  let data;
  try { data = await answer.json(); } catch { return fail(502, 'provider_error', `${body.provider} sent an unreadable answer.`); }
  // Pass back only what the app needs, and never anything that repeats Seymour's secret.
  const keep = ['access_token', 'refresh_token', 'expires_in', 'scope', 'token_type', 'error', 'error_description'];
  return json(Object.fromEntries(keep.filter((k) => k in data && !(typeof data[k] === 'string' && data[k].includes(secret))).map((k) => [k, data[k]])), answer.status);
}

// Feed and page fetching is only for Seymour's own pages, and each device and each
// network address has a limit per minute, so the relay can't be used as an open proxy.
// The limits keep counts for a minute and nothing else.
function fromApp(request, env, url) {
  const site = request.headers.get('sec-fetch-site');
  const origin = request.headers.get('origin');
  if (origin) return allowedOrigins(env, url).has(origin);
  return site === 'same-origin';
}

// The relay hands back whatever a site sent, from Seymour's own address. So its answers
// must only ever be read as data, an image or media, never opened as a page or run as a
// script, style, worker or frame: otherwise a link to /api/fetch?url=<a hostile page>
// would run that page as Seymour, and a script tag pointing here would get past the
// app's Content Security Policy. Browsers say what a request is for (Sec-Fetch-Dest);
// anything else is refused. Old browsers that don't say are already refused above
// unless the request carries Seymour's origin.
const DESTINATIONS = new Set(['empty', 'image', 'audio', 'video']);
function forData(request) {
  const dest = request.headers.get('sec-fetch-dest');
  return !dest || DESTINATIONS.has(dest);
}

// On every relay answer. If one is ever opened as a page anyway, the sandbox gives it no
// origin and no scripts; other sites can't embed it; browsers don't guess its type.
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'none'; sandbox",
  'x-content-type-options': 'nosniff',
  'cross-origin-resource-policy': 'same-origin',
  'referrer-policy': 'no-referrer',
};

function secured(response) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
  return response;
}

const slowDown = () => new Response(JSON.stringify({ error: 'slow_down', error_description: 'Too many requests from this device. Try again in a minute.' }), {
  status: 429, headers: { 'content-type': 'application/json; charset=utf-8', 'retry-after': '60', 'cache-control': 'no-store' },
});

async function withinLimits(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const device = (request.headers.get('x-seymour-device') || '').slice(0, 64);
  const checks = [];
  if (env.LIMIT_IP) checks.push(env.LIMIT_IP.limit({ key: `ip:${ip}` }));
  if (env.LIMIT_DEVICE && device) checks.push(env.LIMIT_DEVICE.limit({ key: `device:${device}` }));
  const results = await Promise.all(checks);
  return results.every((r) => r.success);
}

// Outside services with Seymour's keys (/api/svc/<service>/..., docs/api-access.md): each
// device gets its own allowance per service a minute (LIMIT_SERVICE), on top of the
// limits every relay request has.
async function serviceAllowed(request, env, service) {
  if (!env.LIMIT_SERVICE) return true;
  const device = (request.headers.get('x-seymour-device') || '').slice(0, 64) || `ip:${request.headers.get('cf-connecting-ip') || 'unknown'}`;
  return (await env.LIMIT_SERVICE.limit({ key: `${service}:${device}` })).success;
}

// Feedback and usage counts: a few a minute, from each device and from each network
// address (LIMIT_FEEDBACK), so the inbox and the counts can't be flooded.
async function sparing(request, env, which) {
  if (!env.LIMIT_FEEDBACK) return true;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const device = (request.headers.get('x-seymour-device') || '').slice(0, 64);
  const checks = [env.LIMIT_FEEDBACK.limit({ key: `${which}:ip:${ip}` })];
  if (device) checks.push(env.LIMIT_FEEDBACK.limit({ key: `${which}:device:${device}` }));
  return (await Promise.all(checks)).every((r) => r.success);
}

async function api(request, env, ctx, url) {
  if (url.pathname.startsWith('/api/svc/')) {
    if (!fromApp(request, env, url)) return fail(403, 'not_allowed', 'The relay only answers Seymour.');
    if (!forData(request)) return fail(403, 'not_allowed', "The relay's answers can't be opened as a page or run as code.");
    if (url.pathname === '/api/svc/podcastIndex/search') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      // Your own key's signature (0.11.2) goes on in place of Seymour's, outside the shared allowance.
      const own = ownSignature(request);
      if (own === 'bad') return fail(400, 'invalid_request', 'That signature can\'t be passed on.');
      const paused = pausedAnswer(env, 'podcastIndex', !!own);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || (!own && !(await serviceAllowed(request, env, 'podcastIndex')))) return slowDown();
      return podcastIndexSearch(request, env, ctx, url, own);
    }
    if (url.pathname === '/api/svc/marginalia/search') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'marginalia', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'marginalia'))) return slowDown();
      return marginaliaSearch(request, env, ctx, url);
    }
    if (url.pathname === '/api/svc/places/search') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'places', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'places'))) return slowDown();
      return placesSearch(request, env, ctx, url);
    }
    // Where an event is, for its map pin and weather (7.1.1, 7.2.8); the same allowance as place search.
    if (url.pathname === '/api/svc/places/locate') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'places', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'places'))) return slowDown();
      return placesLocate(request, env, ctx, url);
    }
    // My places (December 11): a city, town or ZIP, or the town at a point; the same allowance as place search.
    if (url.pathname === '/api/svc/places/find') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'places', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'places'))) return slowDown();
      return placesFind(request, env, ctx, url);
    }
    // Civic (December 16): members of Congress for a state and district, from commons' places data.
    if (url.pathname === '/api/svc/places/officials') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'places', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'places'))) return slowDown();
      return placesOfficials(request, env, ctx, url);
    }
    // Places (December 16): a place's county, metro, climate, districts and holidays, from commons' places data.
    if (url.pathname === '/api/svc/places/about') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'places', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'places'))) return slowDown();
      return placesAbout(request, env, ctx, url);
    }
    // A company's open jobs, for the Jobs section (December 11): the board it publishes, an hour at a time.
    if (url.pathname === '/api/svc/jobs/board') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'jobs', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'jobs'))) return slowDown();
      return jobsBoard(request, env, ctx, url);
    }
    // Remote job boards with free public lists (Round 2, December 16): Remotive, Remote OK, Jobicy, Himalayas and Arbeitnow, each kept as its rules ask.
    if (url.pathname === '/api/svc/jobs/remote') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'jobs', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'jobs'))) return slowDown();
      return remoteJobs(request, env, ctx, url);
    }
    // Travel (Round 2, December 16): the State Department's advisories and the FAA's airport delays, read once for everyone and cached.
    if (url.pathname === '/api/svc/travel/advisories' || url.pathname === '/api/svc/travel/delays') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'travel', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'travel'))) return slowDown();
      return travelStatus(request, env, ctx, url);
    }
    // US warnings for the Weather section (December 11): the National Weather Service; the same allowance as forecasts.
    if (url.pathname === '/api/svc/weather/alerts') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'weather', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'weather'))) return slowDown();
      return weatherAlerts(request, env, ctx, url);
    }
    if (url.pathname === '/api/svc/weather') {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'weather', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'weather'))) return slowDown();
      return weatherForecast(request, env, ctx, url);
    }
    // Movies and television for Watchlist: TVmaze and Wikidata, no key, each device's own allowance.
    const tq = titlesRoute(url.pathname);
    if (tq) {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'titles', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'titles'))) return slowDown();
      return titles(request, env, ctx, url, tq);
    }
    // Recalls: NHTSA (vehicles) and CPSC (products), no key, each device's own allowance.
    const rq = recallsRoute(url.pathname);
    if (rq) {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'recalls', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'recalls'))) return slowDown();
      return recalls(request, env, ctx, url, rq);
    }
    // Open government data (relay/src/open-data.js): movers, solar, fires, parks, exploited vulnerabilities.
    const oq = openRoute(url.pathname);
    if (oq) {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, oq, false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, oq))) return slowDown();
      return openData(request, env, ctx, url, oq);
    }
    // Free public data that needs Seymour's key (relay/src/keyed.js): Congress, openFDA, AirNow and the rest, for the new app.
    const kq = keyedRoute(url.pathname);
    if (kq) {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, kq, false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, kq))) return slowDown();
      return keyed(request, env, ctx, url, kq);
    }
    const yt = youtubeRoute(url.pathname);
    if (yt) {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, 'youtube', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env)) || !(await serviceAllowed(request, env, 'youtube'))) return slowDown();
      return youtube(request, env, ctx, url, yt);
    }
    // SponsorBlock and DeArrow need no key, so only the relay's own limits apply.
    const sb = ajayRoute(url.pathname);
    if (sb) {
      if (request.method !== 'GET') return fail(405, 'invalid_request', 'Use GET.');
      const paused = pausedAnswer(env, sb === 'segments' ? 'sponsorBlock' : 'deArrow', false);
      if (paused) return paused;
      if (!(await withinLimits(request, env))) return slowDown();
      return ajay(request, env, ctx, url, sb);
    }
    return fail(404, 'not_found', 'No such service.');
  }
  if (url.pathname === '/api/fetch' || url.pathname === '/api/fetch-batch') {
    if (!fromApp(request, env, url)) return fail(403, 'not_allowed', 'The relay only fetches for Seymour.');
    if (!forData(request)) return fail(403, 'not_allowed', "The relay's answers can't be opened as a page or run as code.");
    if (!(await withinLimits(request, env))) return slowDown();
    if (url.pathname === '/api/fetch' && ['GET', 'HEAD', 'POST'].includes(request.method)) return fetchOne(request, env, ctx);
    if (url.pathname === '/api/fetch-batch' && request.method === 'POST') return fetchBatch(request, ctx, env);
    return fail(405, 'invalid_request', 'Wrong method.');
  }
  // Send feedback and usage counts (relay/src/feedback.js): from the app only, a few a minute
  // from each device or network address, passed on and never kept here.
  if (url.pathname === '/api/feedback' || url.pathname === '/api/usage') {
    if (request.method !== 'POST') return fail(405, 'invalid_request', 'Use POST.');
    if (!fromApp(request, env, url)) return fail(403, 'not_allowed', 'The relay only answers Seymour.');
    if (!forData(request)) return fail(403, 'not_allowed', "The relay's answers can't be opened as a page or run as code.");
    const which = url.pathname === '/api/feedback' ? 'feedback' : 'usage';
    if (!(await withinLimits(request, env)) || !(await sparing(request, env, which))) return slowDown();
    return which === 'feedback' ? sendFeedback(request, env) : countUsage(request, env);
  }
  if (url.pathname === '/api/health') {
    return json({ ok: true, service: 'seymour-relay', phase: 1, keys: keysSet(env) });
  }
  if (url.pathname === '/api/config' && request.method === 'GET') {
    return json(publicConfig(env));
  }
  if (url.pathname === '/api/auth/token') {
    if (request.method !== 'POST') return fail(405, 'invalid_request', 'Use POST.');
    // Sign-ins are rare; a flood would only get Seymour's app blocked by the providers.
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (env.LIMIT_DEVICE && !(await env.LIMIT_DEVICE.limit({ key: `auth:${ip}` })).success) return slowDown();
    return token(request, env, url);
  }
  return fail(404, 'not_found', 'No such relay address.');
}

// The Phase 1 spikes stay at their original addresses as records; everything else is the
// app. Its screens are real paths (/items/unread, /settings/storage, docs/screens.md),
// so a path that isn't a file is answered with the app's page, and every app page and
// script carries the security headers from security/csp.js. The spikes keep the
// headers in dist/_headers, since the older ones predate the policy.
const SPIKES = /^\/(0\d-[a-z-]+|spikes)(\/|$)/;

// Addresses that moved, kept working (site reorganization, December 10, 2026): the old
// address answers with a permanent redirect to where its page is now.
export const MOVED = /** @type {Record<string, string>} */ ({
  '/help/problems': '/help/questions#problems',
  // Addresses people try, which used to show the app's "Not found" (January 1, 2027).
  '/contact': '/about#contact', '/accessibility': '/help/accessibility', '/whats-new': '/help/whats-new', '/changelog': '/help/whats-new',
  '/licenses': '/credits', '/sources-and-licenses': '/credits', '/license': '/about#license', '/faq': '/help/questions',
});

async function app(request, env, url) {
  const moved = MOVED[url.pathname.replace(/\.html$|\/$/, '')];
  if (moved) return Response.redirect(new URL(moved, url).href, 301);
  if (url.pathname === '/' && frontIsWelcome(env)) { const front = await welcomeFront(env, request, url); if (front) return front; }
  const asset = await env.ASSETS.fetch(request);
  if (asset.status !== 404 || /\.[a-z0-9]+$/i.test(url.pathname)) return asset;
  // A screen's address: serve the app's page at that address (it routes itself). Cloudflare
  // serves the page at '/'; it answers '/index.html' with a redirect to '/' and no body.
  // Always the whole page: asked only whether it changed, the store answers 304 with no body, which went out as an
  // empty page (found January 1), and a browser that kept the empty one has to get the real one back.
  const ask = new Headers(request.headers); for (const h of ['If-None-Match', 'If-Modified-Since', 'Range', 'If-Range']) ask.delete(h);
  const page = await env.ASSETS.fetch(new Request(new URL('/', url), { method: request.method === 'HEAD' ? 'HEAD' : 'GET', headers: ask }));
  // An address with no screen still gets the page, which says so, but with the honest status.
  const known = url.pathname === '/' || SCREENS.has(url.pathname.split('/')[1]);
  return new Response(page.body, { status: known ? 200 : 404, headers: page.headers });
}

function withAppHeaders(response, url) {
  const h = new Headers(response.headers);
  for (const [k, v] of Object.entries(headersFor(url.pathname))) h.set(k, v);
  if (url.protocol === 'https:') for (const [k, v] of Object.entries(HTTPS_ONLY)) h.set(k, v);
  // The build's own files carry a hash of what's in them in their names (/assets/name-hash.js),
  // so a copy never goes stale: kept a year without asking again. Everything else is checked.
  if (response.ok && /^\/(?:next\/)?assets\/[^/]+-[A-Za-z0-9_-]{8}\.[a-z0-9]+$/.test(url.pathname)) h.set('Cache-Control', 'public, max-age=31536000, immutable');
  else h.set('Cache-Control', h.get('Cache-Control') || 'public, max-age=0, must-revalidate, no-transform');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: h });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return secured(await api(request, env, ctx, url));
    if (SPIKES.test(url.pathname)) return env.ASSETS.fetch(request);
    return withAppHeaders(await app(request, env, url), url);
  },
};
