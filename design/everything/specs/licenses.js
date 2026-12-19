// LICENSE CHECK (framework pass, Dec 18): every data source gets a "use" class that says what
// Seymour may do with it, given that Seymour is AGPL, free to use, and has paid tiers (Supporter,
// Plus) that several providers' terms count as commercial use. framework.js calls
// SEY.classifyLicenses() after every data file has loaded; tools/check.mjs fails on a
// non-commercial source that is switched on by default or sits in Premium.
//
//   open    public domain, CC0, MIT and similar: any use, including paid tiers
//   credit  CC BY or "credit us" terms: show the credit wherever the data shows
//   share   CC BY-SA or ODbL: used live with credit, or kept as its own file under the same
//           license; never mixed into commons or into Seymour's own lists
//   terms   a provider's API terms that allow use in your own app (limits, caching, credit)
//   nc      non-commercial only: off until the provider gives written permission, or link only
//   link    Seymour links to it and copies nothing
//   yours   the person's own files or exports
//   seymour Seymour's own list, each fact citing its public source
//   check   terms not yet confirmed: one launch task reads them before the source goes live
(function (root) {
  const SEY = root.SEY;
  const OVERRIDE = {
    ebird: ['nc', 'eBird\'s API terms count any use that helps raise revenue, even by a non-profit, as commercial and need written permission. Seymour has paid tiers, so eBird stays off until the Cornell Lab says yes; iNaturalist covers sightings meanwhile.'],
    comicvine: ['nc', 'Non-commercial only: off unless Adam asks Comic Vine and gets permission.'],
    ravelry: ['nc', 'Free patterns only, read-only; ask Ravelry before any paid tier touches it.'],
    iucn: ['link', 'The API is non-commercial only, so Seymour links to the Red List page instead.'],
    ifixit: ['link', 'Guides are CC BY-NC-SA: Seymour links to them and copies nothing.'],
    watchmode: ['terms', 'Free plan: cache at most 30 days, credit Watchmode on the screen, no resale, delete cached data if the account closes.'],
    google_civic: ['terms', 'Google turned down the Representatives methods in April 2025. Seymour uses only the elections and voter info methods; officials come from Seymour\'s own list.'],
    open_brewery_db: ['open', 'MIT-licensed dataset (GitHub openbrewerydb).'],
    scryfall: ['terms', 'Free with a User-Agent and under 10 requests a second; Scryfall data is never behind a paywall, so it stays in the free app.'],
    propublica_np: ['terms', 'Credit ProPublica, one lookup at a time (no bulk copies).'],
    courtlistener: ['terms', 'Opinions are public domain; some data is CC BY-ND, so it is shown as is, with credit, never edited.'],
    mealdb: ['terms', 'Free test key for the preview; a public app needs the one-time supporter key.'],
    cocktaildb: ['terms', 'Free test key for the preview; a public app needs the one-time supporter key.'],
    thesportsdb: ['terms', 'Free key for next and last events; the full key is a low-cost Patreon tier.'],
    exercise_db: ['share', 'free-exercise-db is public domain; wger is CC BY-SA 4.0, kept as its own file with credit.'],
    inaturalist: ['credit', 'Taxa data is open; each photo and observation shows its own CC license and its person\'s name.'],
    mushroom_observer: ['credit', 'Each item shows its own CC license and credit.'],
    thingiverse: ['credit', 'Each design shows its own license; Seymour links to the design page.'],
    sefaria: ['credit', 'Each text shows its own license (many CC).'],
    quran_api: ['credit', 'Each translation shows its edition and translator.'],
    wikitree: ['credit', 'Public profiles only, linked and credited; nothing about living people is fetched.'],
    gbfs: ['credit', 'Each bike share operator\'s feed license, credited.'],
    mobility_db: ['credit', 'The catalog is open; each transit feed shows its agency\'s license.'],
    feed_discovery: ['open', 'Open standards (RSS, Atom, JSON Feed, OPML): no data is copied.'],
    recipe_pages: ['yours', 'The person keeps a copy for their own use; the source link stays with it.'],
    rxnorm: ['terms', 'RxNav is free; Seymour uses RxNorm\'s own names only, which need no UMLS license.'],
    phzm: ['credit', 'Frostline (MIT): free, no key, no rate limit; cache answers. Derived from the PRISM Climate Group bulk files, so Seymour says "not the official USDA Plant Hardiness Zone Map" and credits PRISM at Oregon State.'],
    repology: ['terms', 'No data license is stated. At most one request a second, a custom user agent with a way to report problems, and no bulk crawling (ask for an export instead).'],
    osv: ['credit', 'Each source database has its own license, most CC-BY 4.0 (show credit). Skip Chainguard/Wolfi (CC-BY-NC-ND) and keep Ubuntu (CC-BY-SA 4.0) results separate.'],
    aladhan: ['check', 'Free and needs no account, but its terms give no permission for any specific use. Prayer times now come from the Adhan library on the device; Aladhan stays off until Islamic Network says yes.'],
    homebrew: ['credit', 'BSD 2-Clause (homebrew-core, homebrew-cask and formulae.brew.sh): keep the Homebrew contributors copyright notice in Seymour\'s credits; cache answers.'],
    adhan_js: ['credit', 'MIT: keep the Batoul Apps copyright notice in Seymour\'s credits.'],
    tosdr: ['share', 'ToS;DR contributions are CC BY-SA 3.0 (with an AGPL exception): show credit and keep the grades in their own file, never mixed into Seymour\'s lists.'],
    appledb: ['credit', 'MIT license (data at api.appledb.dev): keep the copyright notice in Seymour\'s credits.'],
    upc_lookup: ['terms', 'UPCitemdb free plan: no sign-up, 100 lookups a day, about one request every 10 seconds, results as-is. Open Food Facts answers first, so this is a fallback.'],
    coinbase_rates: ['terms', 'Public exchange-rates endpoint, no sign-in. Coinbase\'s general terms apply; prices are fetched only when you ask.'],
    feed_relay: ['terms', 'Each publisher\'s terms, like any feed reader: titles, summaries and links, with conditional requests so a feed is fetched once for everyone.'],
    foods: ['share', 'Combines FoodData Central (public domain) with Open Food Facts (ODbL), so the strictest rule applies: credit and keep Open Food Facts data separate.'],
    statuspage: ['terms', 'Each service\'s own public status page; Seymour shows the status and links back.'],
    github_releases: ['terms', 'GitHub\'s terms of service; release feeds are fetched through the relay with caching.'],
    exodus: ['link', 'Link only: opens the Exodus report for an app.'],
    passkeys_directory: ['link', 'Link only: opens the directory entry for a service.'],
    fdroid: ['share', 'F-Droid community content is AGPLv3 or later (each GitLab project has its own LICENSE): credit F-Droid and keep the data in its own file. Seymour is AGPL too.'],
    flathub: ['check', 'Flathub\'s terms forbid copying any part of the service without written permission and forbid crawling. Until admins@flathub.org says yes, link to app pages only.'],
    twofa_directory: ['credit', 'MIT license with attribution: "Data sourced from 2FA Directory by 2factorauth" (2fa.directory/api).'],
    radio_browser: ['terms', 'Free and open source, usable in free and non-free software; clients send an app user agent and pick a server from all.api.radio-browser.info.'],
    spdx: ['open', 'SPDX license list metadata is CC0.'],
    datamuse: ['terms', 'Free up to 100,000 requests a day. From February 1, 2027 every request needs a key, and customer-facing apps are asked to describe themselves; credit Datamuse in the app\'s docs.'],
    cover_art: ['credit', 'Each image shown with credit from its source, never re-hosted.'],
  };
  const CHECK = ['phzm', 'homebrew', 'exodus', 'passkeys_directory', 'appledb', 'tosdr', 'repology', 'coinbase_rates', 'aladhan', 'upc_lookup', 'statuspage', 'osv', 'github_releases', 'feed_relay', 'foods', 'flathub', 'fdroid'];
  function classify(id, d) {
    if (OVERRIDE[id]) return OVERRIDE[id];
    if (CHECK.includes(id)) return ['check', 'Confirm the exact terms before this source goes live.'];
    const l = String(d.license || '');
    if (d.access === 'export' || /^Your own|person's own/i.test(l)) return ['yours', ''];
    if (/^Seymour|written for Seymour/i.test(l)) return ['seymour', ''];
    if (/non-?commercial|BY-NC/i.test(l)) return d.access === 'link' ? ['link', ''] : ['nc', 'Non-commercial terms: off until the provider gives permission.'];
    if (d.access === 'link' || /^Links? only/i.test(l)) return ['link', ''];
    if (/BY-SA|ODbL/i.test(l)) return ['share', ''];
    if (/CC BY|credit|cite|citation|CDLA|link (back|to the)/i.test(l)) return ['credit', ''];
    if (/Public domain|CC0|Unlicense|^MIT|BSD|Apache|^commons|Public (records|data|facts|listing|logs)|Free to (use|reproduce)|open data/i.test(l)) return ['open', ''];
    if (/terms/i.test(l)) return ['terms', ''];
    return ['check', 'Confirm the exact terms before this source goes live.'];
  }
  SEY.licenseClasses = { open: 'Any use', credit: 'Show credit', share: 'Credit + same license, kept separate', terms: 'Provider terms', nc: 'Non-commercial: off until permission', link: 'Link only', yours: 'Your own files', seymour: 'Seymour\'s own list', check: 'Confirm terms before launch' };
  SEY.classifyLicenses = () => {
    for (const [id, d] of Object.entries(SEY.D)) {
      const [use, note] = classify(id, d); d.use = use; if (note) d.useNote = note;
      if (id === 'open_brewery_db') d.license = 'MIT';
      if (id === 'datamuse') { d.secret = 'DATAMUSE_API_KEY'; d.access = 'key'; d.how = 'relay'; d.cost = 'Free key (required from Feb 1, 2027)'; }
      if ((use === 'nc' || use === 'check') && d.access !== 'link') d.optional = true;  // never on by default
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
