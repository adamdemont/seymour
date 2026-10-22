var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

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
    // Microsoft wants the scopes repeated on every token request.
    scope: "https://graph.microsoft.com/Files.ReadWrite.AppFolder offline_access"
  }
};
var MAX_BODY = 8 * 1024;
var json = /* @__PURE__ */ __name((body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  }
}), "json");
var fail = /* @__PURE__ */ __name((status, error, description) => json({ error, error_description: description }, status), "fail");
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
  if (provider.scope) form.set("scope", provider.scope);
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
  return json(Object.fromEntries(keep.filter((k) => k in data).map((k) => [k, data[k]])), answer.status);
}
__name(token, "token");
var src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return json({ ok: true, service: "seymour-relay", phase: 1 });
    }
    if (url.pathname === "/api/config" && request.method === "GET") {
      return json(publicConfig(env));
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

// .wrangler/tmp/bundle-KeuHuP/middleware-insertion-facade.js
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

// .wrangler/tmp/bundle-KeuHuP/middleware-loader.entry.ts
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
