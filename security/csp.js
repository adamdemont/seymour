// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// Seymour's Content Security Policy and other security headers (docs/security.md,
// "What the page may do"). The policy is the browser's own list of what the page may
// load and run, so a mistake in the app's code or a sanitizer gap can't turn into
// running someone else's code.

const join = (policy) => Object.entries(policy).map(([k, v]) => (v.length ? `${k} ${v.join(' ')}` : k)).join('; ');

const BASE = {
  'default-src': ["'none'"],
  // Seymour's own scripts only. WebAssembly (SQLite, the audio converter) may compile;
  // nothing may be built from text (no eval, no inline scripts, no event attributes).
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  // Seymour's own style sheets. Themes set colors through the style object, which this
  // allows; style attributes in markup are refused.
  'style-src': ["'self'"],
  // Item images: through the image proxy ('self') or, with it off, from their sites.
  'img-src': ["'self'", 'data:', 'blob:', 'https:'],
  // Audio and video (decided with the shared player, v0.4): episodes stream straight from
  // their hosts, which can be any of thousands, behind any number of measurement
  // redirects, so any https address; a plain-http episode plays through the relay
  // ('self'), and a saved one from the device's own files (blob:, spike 4). Nothing else:
  // no http:, data: or wildcard. Media can't run anything, the page sends no referrer,
  // and the player is a plain audio element that reads nothing from the audio, so no
  // host needs to allow CORS and connect-src plays no part in it.
  'media-src': ["'self'", 'blob:', 'https:'],
  // Chosen web fonts are downloaded through the relay and kept on the device.
  'font-src': ["'self'"],
  'worker-src': ["'self'"],
  'manifest-src': ["'self'"],
  // YouTube's player, in its privacy-enhanced form, is the only outside frame (the app
  // adds YouTube's ordinary player below, for privacy-enhanced mode off).
  'frame-src': ['https://www.youtube-nocookie.com'],
  'object-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
  'frame-ancestors': ["'none'"],
  // Trusted Types (every major browser since early 2026): HTML can only be set through
  // the sanitizer's policy, and script addresses only through Seymour's own.
  'require-trusted-types-for': ["'script'"],
  'trusted-types': ['seymour-item', 'seymour-url', 'seymour-inert'],
  'upgrade-insecure-requests': [],
};

// The app (Phase 3). connect-src can't be narrow: Seymour reads feeds straight from the
// sites that allow it (docs/decisions/0001), and talks to the cloud providers directly
// (Google Drive, Dropbox and OneDrive: sync/cloud/). Signing in to them adds nothing
// here: their sign-in pages are where the page goes (a top-level navigation, which the
// policy doesn't govern), not something it loads, and no provider's script, style, frame
// or window runs in Seymour. security/csp.test.js holds the policy to exactly this.
//
// The Video module's overlay (3.10.5) frames YouTube's player: youtube-nocookie.com with
// privacy-enhanced mode on (the default), youtube.com with it off. No other host, and
// only as a frame: YouTube's script never runs in the page (docs/security.md).
//
// Social (R7): a Nostr account's notes come from public relays, which answer only over
// secure WebSockets (wss:), any of many hosts as feeds are. Nothing they send runs: notes
// are text, cleaned like any feed's (app/social-reader.js).
export const APP = { ...BASE, 'connect-src': ["'self'", 'https:', 'wss:'], 'frame-src': ['https://www.youtube-nocookie.com', 'https://www.youtube.com'] };

// Spike 5 runs the same policy, except that it fetches nothing from outside.
export const SPIKE = { ...BASE, 'connect-src': ["'self'"] };

// The new app (next/, at /next/). It asks nobody directly: every question goes through the
// relay ('self'), so connect-src is closed to every other site.
// Pictures are its own or the device's; only sound streams from its host, when you press
// Play, as in APP. No frames, and one Trusted Types policy: the addresses of its own workers.
export const NEXT = {
  ...BASE, 'connect-src': ["'self'"], 'img-src': ["'self'", 'data:', 'blob:'], 'frame-src': ["'none'"], 'trusted-types': ['seymour-url'],
};

// The one file of the new app that reaches a cloud (next/app/cloud.worker.js): a worker follows the rule it is served with, so the
// page stays closed. Only the three providers: Dropbox; Google's files and its sign-out; Microsoft Graph and where it keeps the files.
export const CLOUD = {
  ...NEXT, 'connect-src': ["'self'", 'https://api.dropboxapi.com', 'https://content.dropboxapi.com', 'https://www.googleapis.com', 'https://oauth2.googleapis.com',
    'https://graph.microsoft.com', 'https://*.microsoftpersonalcontent.com', 'https://*.1drv.com', 'https://*.sharepoint.com'],
};

// Sent with every page and script of the app. The frames the policy allows (YouTube's
// players) may also autoplay, go full screen, shrink to picture-in-picture and play
// protected video; nothing else may.
export const headers = (policy = APP, devices = '()') => {
  const players = policy['frame-src'].filter((s) => s !== "'none'").map((s) => ` "${s}"`).join('');
  return {
    'Content-Security-Policy': join(policy),
    // Nothing tells a site you came from Seymour. YouTube's player is the exception (it
    // refuses to play without knowing where it's embedded), set on its frame alone.
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    // Popups and other sites' pages can't reach back into Seymour's window.
    'Cross-Origin-Opener-Policy': 'same-origin',
    // Seymour never uses these; the player may use what playing a video needs. Location is
    // Seymour's own, asked only when you tap Use my location (My places, December 11).
    'Permissions-Policy': [
      `camera=${devices}`, `microphone=${devices}`, 'geolocation=(self)', 'payment=()', 'usb=()', 'browsing-topics=()',
      `autoplay=(self${players})`, `fullscreen=(self${players})`, `picture-in-picture=(self${players})`, `encrypted-media=(self${players})`,
    ].join(', '),
  };
};

// The new app's: the same, but the camera and microphone are allowed to this site itself, never to
// a frame. It opens them only on a press, to scan a barcode, photograph a page, tune or record, and
// lets go as soon as that is done (next/app/ui/capture.js, next/app/ui/files.js).
export const nextHeaders = () => headers(NEXT, '(self)');
/** The headers for an address on this site. @param {string} pathname */
export const headersFor = (pathname) => (/^\/next\/assets\/cloud\.worker-[\w-]+\.js$/.test(pathname) ? headers(CLOUD, '(self)') : /^\/next(\/|$)/.test(pathname) ? nextHeaders() : headers());

// HTTPS only, for two years once a browser has seen it: added by the relay to pages it
// serves over https alone, since Chromium also keeps it for a plain-http test or local
// server and then can't reach that server (docs/security.md). Not for subdomains, and not
// on the browsers' preload list, which is hard to undo (docs/security.md, Before launch).
export const HTTPS_ONLY = { 'Strict-Transport-Security': 'max-age=63072000' };

export const policyText = join;
