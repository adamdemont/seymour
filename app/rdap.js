// A domain's registration from RDAP (Websites, Domains; December 16), the public registry
// lookup that replaced WHOIS. Asked from this device through rdap.org, which sends the
// question on to the registry for that ending (.com, .org, .io and so on); only the domain's
// name is sent. Gives when it was registered, when it expires and who the registrar is.
// RDAP answers are open data under each registry's terms; nothing is stored but what you save.

/** @typedef {{ id: string, name: string, detail: string, values: { [col: string]: unknown } }} LookupHit */

/** YYYY-MM-DD from an RDAP date. @param {unknown} s */
const dayOf = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

/** A vCard array's FN. @param {any} entity */
function nameOf(entity) {
  const card = Array.isArray(entity?.vcardArray?.[1]) ? entity.vcardArray[1] : [];
  const fn = card.find((/** @type {any} */ x) => Array.isArray(x) && x[0] === 'fn');
  const v = typeof fn?.[3] === 'string' ? fn[3].trim() : '';
  return v ? v.slice(0, 200) : null;
}

/**
 * What an RDAP domain answer says, or null when it isn't one.
 * @param {any} body @returns {{ name: string, registered: string | null, expires: string | null, registrar: string | null } | null}
 */
export function domainOf(body) {
  if (!body || body.objectClassName !== 'domain' || typeof body.ldhName !== 'string') return null;
  const events = Array.isArray(body.events) ? body.events : [];
  const when = (/** @type {string} */ action) => dayOf(events.find((/** @type {any} */ e) => e?.eventAction === action)?.eventDate);
  const entities = Array.isArray(body.entities) ? body.entities : [];
  const registrar = entities.find((/** @type {any} */ e) => Array.isArray(e?.roles) && e.roles.includes('registrar'));
  return { name: body.ldhName.toLowerCase(), registered: when('registration'), expires: when('expiration'), registrar: registrar ? nameOf(registrar) : null };
}

/**
 * Look a domain up. Throws when RDAP can't be reached or doesn't know it (the form says so).
 * @param {string} name a bare domain, e.g. example.com @param {AbortSignal} [signal] @param {(d: NonNullable<ReturnType<typeof domainOf>>) => string} [detail]
 * @returns {Promise<LookupHit[]>}
 */
export async function findDomain(name, signal, detail = (d) => [d.registrar, d.expires].filter(Boolean).join(' · ')) {
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(name)) return [];
  const r = await fetch(`https://rdap.org/domain/${encodeURIComponent(name)}`, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: { accept: 'application/rdap+json, application/json' }, signal });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`rdap ${r.status}`);
  const d = domainOf(await r.json());
  if (!d) return [];
  /** @type {{ [col: string]: unknown }} */
  const values = { Name: d.name };
  if (d.expires) values.ExpirationDate = d.expires;
  if (d.registered) values.RegisteredDate = d.registered;
  if (d.registrar) values.RegistrarOrganizationID = d.registrar;
  return [{ id: d.name, name: d.name, detail: detail(d), values }];
}
