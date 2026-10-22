var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// relay/src/address.js
var MAX_URL_LENGTH = 2048;
var PORTS = /* @__PURE__ */ new Set(["", "80", "443", "8080", "8443"]);
var RefusedAddress = class extends Error {
  static {
    __name(this, "RefusedAddress");
  }
  constructor(reason) {
    super(reason);
    this.name = "RefusedAddress";
  }
};
function ipv4(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((p) => p <= 255) ? parts : null;
}
__name(ipv4, "ipv4");
function privateV4([a, b, c]) {
  return a === 0 || a === 10 || a === 127 || a >= 224 || a === 100 && b >= 64 && b <= 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 192 && b === 0 && (c === 0 || c === 2) || a === 198 && (b === 18 || b === 19) || a === 198 && b === 51 && c === 100 || a === 203 && b === 0 && c === 113;
}
__name(privateV4, "privateV4");
function expandV6(host) {
  let h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h.includes("%")) return null;
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (tail) {
    const v4 = ipv4(tail[1]);
    if (!v4) return null;
    h = h.slice(0, -tail[1].length) + `${(v4[0] << 8 | v4[1]).toString(16)}:${(v4[2] << 8 | v4[3]).toString(16)}`;
  }
  const [head, rest] = h.split("::");
  if (h.split("::").length > 2) return null;
  const left = head ? head.split(":") : [];
  const right = rest !== void 0 && rest !== "" ? rest.split(":") : [];
  const missing = 8 - left.length - right.length;
  if (rest === void 0 ? left.length !== 8 : missing < 1) return null;
  const groups = [...left, ...Array(rest === void 0 ? 0 : missing).fill("0"), ...right].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => g >= 0 && g <= 65535) ? groups : null;
}
__name(expandV6, "expandV6");
function privateV6(g) {
  if (g.every((x) => x === 0)) return true;
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true;
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 65535 || g[5] === 0)) {
    return privateV4([g[6] >> 8, g[6] & 255, g[7] >> 8]);
  }
  if (g[0] === 100 && g[1] === 65435) return privateV4([g[6] >> 8, g[6] & 255, g[7] >> 8]);
  return (g[0] & 65024) === 64512 || (g[0] & 65472) === 65152 || (g[0] & 65280) === 65280 || g[0] === 8193 && g[1] === 3512 || g[0] === 8193 && g[1] < 512 || g[0] === 8194;
}
__name(privateV6, "privateV6");
var LOCAL_NAMES = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|home\.arpa|in-addr\.arpa|ip6\.arpa|onion)$/i;
function checkAddress(raw) {
  if (typeof raw !== "string" || !raw) throw new RefusedAddress("No address given.");
  if (raw.length > MAX_URL_LENGTH) throw new RefusedAddress("The address is too long.");
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new RefusedAddress("That isn't a web address.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new RefusedAddress("Only http and https addresses can be fetched.");
  if (url.username || url.password) throw new RefusedAddress("Addresses with a user name or password can't be fetched.");
  if (!PORTS.has(url.port)) throw new RefusedAddress(`Port ${url.port} isn't allowed.`);
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) throw new RefusedAddress("The address has no host.");
  const v4 = ipv4(host);
  if (v4) {
    if (privateV4(v4)) throw new RefusedAddress("That address is on a private or reserved network.");
    return url;
  }
  if (host.startsWith("[") || host.includes(":")) {
    const v6 = expandV6(host);
    if (!v6 || privateV6(v6)) throw new RefusedAddress("That address is on a private or reserved network.");
    return url;
  }
  if (!host.includes(".")) throw new RefusedAddress("That name only works inside a private network.");
  if (LOCAL_NAMES.test(host)) throw new RefusedAddress("That name only works inside a private network.");
  if (/^\d+$/.test(host.split(".").pop())) throw new RefusedAddress("That isn't a valid address.");
  return url;
}
__name(checkAddress, "checkAddress");

// relay/src/fetcher.js
var USER_AGENT = "Seymour/0.1 (feed reader; +https://seymour.adam-demont.workers.dev)";
var LIMITS = { redirects: 5, timeoutMs: 2e4, maxBytes: 10 * 1024 * 1024 };
var ACCEPT = "application/rss+xml, application/atom+xml, application/feed+json, application/xml;q=0.9, text/xml;q=0.9, text/calendar;q=0.9, text/html;q=0.8, */*;q=0.5";
var FetchProblem = class extends Error {
  static {
    __name(this, "FetchProblem");
  }
  constructor(message, code) {
    super(message);
    this.name = "FetchProblem";
    this.code = code;
  }
};
async function safeFetch(rawUrl, { etag, modified, range, accept = ACCEPT, cacheTtl = 0, signal, budget } = {}) {
  let url = checkAddress(rawUrl);
  const redirects = [];
  const timeout = AbortSignal.timeout(LIMITS.timeoutMs);
  const abort = signal ? AbortSignal.any([signal, timeout]) : timeout;
  for (; ; ) {
    const headers = new Headers({ "user-agent": USER_AGENT, accept });
    if (!redirects.length && etag) headers.set("if-none-match", etag);
    if (!redirects.length && modified) headers.set("if-modified-since", modified);
    if (range) headers.set("range", range);
    if (budget) {
      if (budget.left <= 0) throw new FetchProblem("This batch reached its limit of requests; check this feed again in the next batch.", "busy");
      budget.left -= 1;
    }
    let response;
    try {
      response = await fetch(url.toString(), {
        method: "GET",
        headers,
        redirect: "manual",
        signal: abort,
        // Cloudflare's own cache: one fetch of a popular feed serves everyone for a few
        // minutes. Never used with conditional or partial requests.
        cf: cacheTtl && !etag && !modified && !range ? { cacheTtl, cacheEverything: true } : void 0
      });
    } catch (e) {
      if (timeout.aborted) throw new FetchProblem(`${url.hostname} took longer than ${LIMITS.timeoutMs / 1e3} seconds to answer.`, "timeout");
      throw new FetchProblem(`Couldn't reach ${url.hostname}: ${e.message}`, "unreachable");
    }
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      const location = response.headers.get("location");
      response.body?.cancel();
      if (!location) throw new FetchProblem(`${url.hostname} sent a redirect without an address.`, "bad_redirect");
      if (redirects.length >= LIMITS.redirects) throw new FetchProblem("Too many redirects.", "too_many_redirects");
      let next;
      try {
        next = new URL(location, url);
      } catch {
        throw new FetchProblem(`${url.hostname} redirected to an invalid address.`, "bad_redirect");
      }
      try {
        url = checkAddress(next.toString());
      } catch (e) {
        if (e instanceof RefusedAddress) throw new FetchProblem(`Redirected to an address that isn't allowed: ${e.message}`, "refused");
        throw e;
      }
      redirects.push({ status: response.status, to: url.toString() });
      continue;
    }
    return { response, finalUrl: url.toString(), redirects };
  }
}
__name(safeFetch, "safeFetch");
async function readLimited(response, maxBytes = LIMITS.maxBytes) {
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxBytes) {
    response.body?.cancel();
    throw new FetchProblem(`The file is larger than ${maxBytes / 1048576} MB.`, "too_large");
  }
  if (!response.body) return new Uint8Array(0);
  const reader = response.body.getReader();
  const parts = [];
  let size = 0;
  for (; ; ) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      reader.cancel();
      throw new FetchProblem(`The file is larger than ${maxBytes / 1048576} MB.`, "too_large");
    }
    parts.push(value);
  }
  if (parts.length === 1) return parts[0];
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
__name(readLimited, "readLimited");

// relay/src/feeds.js
var BATCH = { maxItems: 30, parallel: 6, cacheTtl: 300, subrequests: 48 };
var encoder = new TextEncoder();
var PASS_HEADERS = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified", "cache-control"];
var problem = /* @__PURE__ */ __name((e) => ({
  error: e.message,
  code: e instanceof RefusedAddress ? "refused" : e instanceof FetchProblem ? e.code : "failed"
}), "problem");
function json(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
__name(json, "json");
async function fetchOne(request) {
  const q = new URL(request.url).searchParams;
  const t0 = Date.now();
  try {
    const { response, finalUrl, redirects } = await safeFetch(q.get("url"), {
      etag: q.get("etag") || void 0,
      modified: q.get("modified") || void 0,
      range: request.headers.get("range") || void 0,
      cacheTtl: q.get("fresh") ? 0 : BATCH.cacheTtl
    });
    const headers = new Headers({
      "cache-control": "no-store",
      "x-seymour-status": String(response.status),
      "x-seymour-final-url": finalUrl,
      "x-seymour-redirects": String(redirects.length),
      "x-seymour-ms": String(Date.now() - t0),
      "x-seymour-cache": response.headers.get("cf-cache-status") || "none",
      "access-control-expose-headers": "x-seymour-status, x-seymour-final-url, x-seymour-redirects, x-seymour-ms, x-seymour-cache, etag, last-modified, content-range"
    });
    for (const h of PASS_HEADERS) if (response.headers.has(h)) headers.set(h, response.headers.get(h));
    return new Response(response.status === 304 ? null : response.body, {
      status: response.status === 304 || response.status === 206 || response.ok ? response.status : 502,
      headers
    });
  } catch (e) {
    return json(problem(e), e instanceof RefusedAddress ? 400 : 502);
  }
}
__name(fetchOne, "fetchOne");
function frame(details, body = new Uint8Array(0)) {
  const meta = encoder.encode(JSON.stringify(details));
  const out = new Uint8Array(8 + meta.length + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, meta.length, true);
  out.set(meta, 4);
  view.setUint32(4 + meta.length, body.length, true);
  out.set(body, 8 + meta.length);
  return out;
}
__name(frame, "frame");
async function fetchBatch(request, ctx) {
  let items;
  try {
    const body = await request.json();
    items = body.items;
  } catch {
    return json({ error: 'Send JSON: { "items": [{ "url": "...", "etag": "...", "modified": "..." }] }' }, 400);
  }
  if (!Array.isArray(items) || !items.length) return json({ error: "No feeds given." }, 400);
  if (items.length > BATCH.maxItems) return json({ error: `At most ${BATCH.maxItems} feeds per batch.` }, 400);
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const budget = { left: BATCH.subrequests };
  const work = (async () => {
    let next = 0;
    const lane = /* @__PURE__ */ __name(async () => {
      while (next < items.length) {
        const i = next++;
        const item = items[i] || {};
        const t0 = Date.now();
        const details = { i, url: item.url };
        let body;
        try {
          const { response, finalUrl, redirects } = await safeFetch(item.url, { etag: item.etag, modified: item.modified, cacheTtl: BATCH.cacheTtl, budget });
          Object.assign(details, {
            status: response.status,
            finalUrl,
            redirects: redirects.length,
            contentType: response.headers.get("content-type") || "",
            etag: response.headers.get("etag") || "",
            modified: response.headers.get("last-modified") || "",
            cache: response.headers.get("cf-cache-status") || "none"
          });
          body = response.status === 304 ? void 0 : await readLimited(response);
          if (!response.ok && response.status !== 304) body = void 0;
        } catch (e) {
          Object.assign(details, problem(e));
        }
        details.ms = Date.now() - t0;
        details.bytes = body?.length ?? 0;
        await writer.write(frame(details, body));
      }
    }, "lane");
    await Promise.all(Array.from({ length: Math.min(BATCH.parallel, items.length) }, lane));
    await writer.write(frame({ done: true }));
    await writer.close();
  })().catch((e) => writer.abort(e));
  ctx?.waitUntil?.(work);
  return new Response(readable, { headers: { "content-type": "application/vnd.seymour.frames", "cache-control": "no-store" } });
}
__name(fetchBatch, "fetchBatch");

// relay/src/index.js
var PROVIDERS = {
  google: {
    tokenUrl: "https://oauth2.googleapis.com/token",
    clientId: /* @__PURE__ */ __name((env) => env.GOOGLE_CLIENT_ID, "clientId"),
    secret: /* @__PURE__ */ __name((env) => env.GOOGLE_CLIENT_SECRET, "secret")
  },
  microsoft: {
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    clientId: /* @__PURE__ */ __name((env) => env.MICROSOFT_CLIENT_ID, "clientId"),
    secret: /* @__PURE__ */ __name((env) => env.MICROSOFT_CLIENT_SECRET, "secret"),
    // Microsoft wants the scopes repeated on every token request, and a refresh may only
    // ask for scopes the person agreed to. So the page sends back the ones it was given,
    // checked against this list.
    scope: "https://graph.microsoft.com/Files.ReadWrite.AppFolder https://graph.microsoft.com/User.Read offline_access",
    allowedScopes: ["https://graph.microsoft.com/Files.ReadWrite.AppFolder", "https://graph.microsoft.com/User.Read", "offline_access", "openid", "profile", "email"],
    // For refreshes that don't say: the one scope every Seymour sign-in has.
    refreshScope: "https://graph.microsoft.com/Files.ReadWrite.AppFolder offline_access"
  }
};
var MAX_BODY = 8 * 1024;
var json2 = /* @__PURE__ */ __name((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  }
}), "json");
var fail = /* @__PURE__ */ __name((status, error, description) => json2({ error, error_description: description }, status), "fail");
function allowedOrigins(env, url) {
  const extra = (env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean);
  return /* @__PURE__ */ new Set([url.origin, ...extra]);
}
__name(allowedOrigins, "allowedOrigins");
function publicConfig(env) {
  return {
    google: env.GOOGLE_CLIENT_ID ? {
      clientId: env.GOOGLE_CLIENT_ID,
      apiKey: env.GOOGLE_API_KEY || null,
      appId: env.GOOGLE_PROJECT_NUMBER || null,
      ready: Boolean(env.GOOGLE_CLIENT_SECRET)
    } : null,
    microsoft: env.MICROSOFT_CLIENT_ID ? {
      clientId: env.MICROSOFT_CLIENT_ID,
      ready: Boolean(env.MICROSOFT_CLIENT_SECRET)
    } : null,
    dropbox: env.DROPBOX_APP_KEY ? { appKey: env.DROPBOX_APP_KEY, ready: true } : null
  };
}
__name(publicConfig, "publicConfig");
async function token(request, env, url) {
  const origin = request.headers.get("origin");
  if (!origin || !allowedOrigins(env, url).has(origin)) {
    return fail(403, "origin_not_allowed", "Requests must come from the Seymour app.");
  }
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) {
    return fail(415, "invalid_request", "Send JSON.");
  }
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, "invalid_request", "Request too large.");
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "invalid_request", "Request is not valid JSON.");
  }
  const provider = PROVIDERS[body.provider];
  if (!provider) return fail(400, "invalid_request", "Unknown provider.");
  const clientId = provider.clientId(env);
  const secret = provider.secret(env);
  if (!clientId || !secret) return fail(503, "not_configured", `Sign-in with ${body.provider} isn't set up on this relay yet.`);
  const form = new URLSearchParams({ client_id: clientId, client_secret: secret });
  if (body.grant_type === "authorization_code") {
    const { code, code_verifier: verifier, redirect_uri: redirect } = body;
    if (typeof code !== "string" || typeof verifier !== "string" || typeof redirect !== "string") {
      return fail(400, "invalid_request", "Missing code, code_verifier or redirect_uri.");
    }
    let redirectUrl;
    try {
      redirectUrl = new URL(redirect);
    } catch {
      return fail(400, "invalid_request", "Bad redirect_uri.");
    }
    if (!allowedOrigins(env, url).has(redirectUrl.origin)) return fail(400, "invalid_request", "redirect_uri not allowed.");
    form.set("grant_type", "authorization_code");
    form.set("code", code);
    form.set("code_verifier", verifier);
    form.set("redirect_uri", redirect);
  } else if (body.grant_type === "refresh_token") {
    if (typeof body.refresh_token !== "string") return fail(400, "invalid_request", "Missing refresh_token.");
    form.set("grant_type", "refresh_token");
    form.set("refresh_token", body.refresh_token);
  } else {
    return fail(400, "unsupported_grant_type", "Use authorization_code or refresh_token.");
  }
  if (provider.scope) {
    let scope = body.grant_type === "refresh_token" ? provider.refreshScope : provider.scope;
    if (body.grant_type === "refresh_token" && typeof body.scope === "string" && body.scope.trim()) {
      const asked = body.scope.trim().split(/\s+/).map((x) => x.startsWith("https://") || provider.allowedScopes.includes(x) ? x : `https://graph.microsoft.com/${x}`);
      if (asked.some((x) => !provider.allowedScopes.includes(x))) return fail(400, "invalid_scope", "Scope not allowed.");
      scope = [.../* @__PURE__ */ new Set([...asked, "offline_access"])].join(" ");
    }
    form.set("scope", scope);
  }
  let answer;
  try {
    answer = await fetch(provider.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: form
    });
  } catch {
    return fail(502, "provider_unreachable", `Couldn't reach ${body.provider}.`);
  }
  let data;
  try {
    data = await answer.json();
  } catch {
    return fail(502, "provider_error", `${body.provider} sent an unreadable answer.`);
  }
  const keep = ["access_token", "refresh_token", "expires_in", "scope", "token_type", "error", "error_description"];
  return json2(Object.fromEntries(keep.filter((k) => k in data).map((k) => [k, data[k]])), answer.status);
}
__name(token, "token");
function fromApp(request, env, url) {
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if (origin) return allowedOrigins(env, url).has(origin);
  return site === "same-origin";
}
__name(fromApp, "fromApp");
async function withinLimits(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const device = (request.headers.get("x-seymour-device") || "").slice(0, 64);
  const checks = [];
  if (env.LIMIT_IP) checks.push(env.LIMIT_IP.limit({ key: `ip:${ip}` }));
  if (env.LIMIT_DEVICE && device) checks.push(env.LIMIT_DEVICE.limit({ key: `device:${device}` }));
  const results = await Promise.all(checks);
  return results.every((r) => r.success);
}
__name(withinLimits, "withinLimits");
var src_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/fetch" || url.pathname === "/api/fetch-batch") {
      if (!fromApp(request, env, url)) return fail(403, "not_allowed", "The relay only fetches for Seymour.");
      if (!await withinLimits(request, env)) {
        return new Response(JSON.stringify({ error: "slow_down", error_description: "Too many requests from this device. Try again in a minute." }), {
          status: 429,
          headers: { "content-type": "application/json; charset=utf-8", "retry-after": "60", "cache-control": "no-store" }
        });
      }
      if (url.pathname === "/api/fetch" && (request.method === "GET" || request.method === "HEAD")) return fetchOne(request);
      if (url.pathname === "/api/fetch-batch" && request.method === "POST") return fetchBatch(request, ctx);
      return fail(405, "invalid_request", "Wrong method.");
    }
    if (url.pathname === "/api/health") {
      return json2({ ok: true, service: "seymour-relay", phase: 1 });
    }
    if (url.pathname === "/api/config" && request.method === "GET") {
      return json2(publicConfig(env));
    }
    if (url.pathname === "/api/auth/token") {
      if (request.method !== "POST") return fail(405, "invalid_request", "Use POST.");
      return token(request, env, url);
    }
    if (url.pathname.startsWith("/api/")) return fail(404, "not_found", "No such relay address.");
    return env.ASSETS.fetch(request);
  }
};

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-VyfnHE/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-VyfnHE/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
