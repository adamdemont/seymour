// Requests to cloud providers: signs them, retries when the provider is busy or the
// network drops, and refreshes an expired sign-in once.

export class CloudError extends Error {
  constructor(message, { status = 0, code = '', provider = '' } = {}) {
    super(message);
    this.name = 'CloudError';
    Object.assign(this, { status, code, provider });
  }
}

export class SignedOut extends Error {
  constructor(provider) { super(`Seymour's access to ${provider} has ended. Reconnect to keep syncing.`); this.name = 'SignedOut'; this.provider = provider; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// tokens: { get({ force }) } returning an access token. Stats are counted per call so the
// test page can show what each sync costs.
export function makeRequester({ provider, tokens, stats }) {
  return async function request(url, init = {}, { auth = true, retries = 4, ok = [] } = {}) {
    let force = false;
    for (let attempt = 0; ; attempt += 1) {
      const headers = new Headers(init.headers || {});
      if (auth) headers.set('authorization', `Bearer ${await tokens.get({ force })}`);
      let res;
      const t0 = performance.now();
      try {
        res = await fetch(url, { ...init, headers });
      } catch (e) {
        if (attempt >= retries) throw new CloudError(`Couldn't reach ${provider}: ${e.message}`, { provider });
        await sleep(400 * 2 ** attempt + Math.random() * 300);
        continue;
      } finally {
        if (stats) { stats.requests += 1; stats.ms += performance.now() - t0; }
      }
      if (res.status === 401 && auth && !force) {
        force = true; // the token was refused: refresh it and try once more
        continue;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        const after = Number(res.headers.get('retry-after'));
        await sleep(after > 0 ? Math.min(after, 60) * 1000 : 500 * 2 ** attempt + Math.random() * 300);
        continue;
      }
      if (!res.ok && !ok.includes(res.status)) {
        let detail = '';
        try { detail = (await res.text()).slice(0, 300); } catch { /* ignore */ }
        throw new CloudError(`${provider} answered ${res.status}: ${detail}`, { status: res.status, provider, code: detail });
      }
      return res;
    }
  };
}

export const concat = (pieces, size = pieces.reduce((n, p) => n + p.length, 0)) => {
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of pieces) { out.set(p, at); at += p.length; }
  return out;
};

// Cuts a list of byte pieces into chunks of exactly `size` bytes (the last may be shorter).
export function* rechunk(pieces, size) {
  let parts = [];
  let have = 0;
  for (const p of pieces) {
    parts.push(p);
    have += p.length;
    while (have >= size) {
      const out = new Uint8Array(size);
      let at = 0;
      while (at < size) {
        const part = parts[0];
        const use = Math.min(part.length, size - at);
        out.set(part.subarray(0, use), at);
        at += use;
        if (use === part.length) parts.shift(); else parts[0] = part.subarray(use);
      }
      have -= size;
      yield out;
    }
  }
  if (have) yield concat(parts, have);
  parts = null;
}
