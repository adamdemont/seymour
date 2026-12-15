// The demo library the install screenshots show (scripts/screenshots.mjs): twenty sources
// (news, science, technology, three podcasts, four YouTube channels and a calendar), a few
// tasks and events. Every source is made up, with its address on a .example domain, so
// the shots never put invented stories under a real outlet's name. Written out here
// rather than fetched, so every capture shows the same library, and every time is counted
// back from the moment of capture. Pictures are
// drawn by the capture script (scripts/screenshots/pictures.js), never downloaded.

import * as store from '../../db/v2/store.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The library's sources, each with its items: [hours ago, title, summary?]. */
export const SOURCES = [
  // News
  { section: 'Articles', name: 'The Daily Lantern', address: 'https://dailylantern.example/feed.xml', website: 'https://dailylantern.example/', category: 'News', items: [
    [0.4, 'Why city trees are getting a second look from planners', 'Cities are counting their trees again, block by block, and finding shade where they least expected it.'],
    [3, 'The quiet comeback of the public library', 'Branches are adding repair cafés, seed libraries and late hours, and the crowds are following.'],
    [9, 'What a year of four-day weeks taught one small town'],
    [27, 'How the night shift keeps a hospital running'],
  ] },
  { section: 'Articles', name: 'Harbor City Herald', address: 'https://harborherald.example/rss', website: 'https://harborherald.example/', category: 'News', items: [
    [1.2, 'The village that runs on its own river', 'A hydro scheme built by neighbors now lights every home in the valley.'],
    [5, 'Inside the race to save Europe’s oldest orchards'],
    [14, 'Why sea glass is getting harder to find'],
  ] },
  { section: 'Articles', name: 'World Desk', address: 'https://worlddesk.example/feed', website: 'https://worlddesk.example/', category: 'News', items: [
    [2.1, 'The long walk: retracing a pilgrim route across northern Spain', 'Eight hundred kilometers, one notebook, and a lot of shared bread.'],
    [11, 'Meet the people mapping every bench in London'],
  ] },
  { section: 'Articles', name: 'Morning Ledger', address: 'https://morningledger.example/feed', website: 'https://morningledger.example/', category: 'News', items: [
    [4, 'Shipping lines test sails again as fuel costs bite'],
    [19, 'A guide to how weather satellites see a storm form'],
  ] },
  // Science
  { section: 'Articles', name: 'Orbit Weekly', address: 'https://orbitweekly.example/feed', website: 'https://orbitweekly.example/', category: 'Science', items: [
    [0.8, 'A deep look into a stellar nursery', 'New infrared images show young stars still wrapped in the dust they formed from.'],
    [7, 'How astronauts grow lettuce in orbit'],
    [30, 'Tracking the solar wind from a million miles away'],
  ] },
  { section: 'Articles', name: 'Field & Fossil', address: 'https://fieldandfossil.example/rss', website: 'https://fieldandfossil.example/', category: 'Science', items: [
    [6, 'The surprising history of the humble pencil', 'Graphite, cedar and a little clay: how a simple tool changed how the world writes.'],
    [22, 'Why octopuses dream, maybe'],
  ] },
  { section: 'Articles', name: 'Curious Places', address: 'https://curiousplaces.example/feed', website: 'https://curiousplaces.example/', category: 'Science', items: [
    [8, 'A lighthouse keeper’s logbook, two centuries on'],
    [36, 'The underground river you can kayak in Mexico'],
  ] },
  // Technology
  { section: 'Articles', name: 'Circuit Notes', address: 'https://circuitnotes.example/feed', website: 'https://circuitnotes.example/', category: 'Technology', items: [
    [1.6, 'The best e-readers to give this year', 'Warm lights, waterproof bodies and pages that turn faster than ever.'],
    [10, 'Why repairable phones are finally catching on'],
  ] },
  { section: 'Articles', name: 'The Patch Bay', address: 'https://patchbay.example/feed', website: 'https://patchbay.example/', category: 'Technology', items: [
    [2.8, 'How a forty-year-old file format still runs the world'],
    [16, 'Inside the data center that heats a swimming pool'],
  ] },
  { section: 'Articles', name: 'Open Signal', address: 'https://opensignal.example/rss', website: 'https://opensignal.example/', category: 'Technology', items: [
    [12, 'The slow, steady case for RSS', 'Feeds never went away. They just waited for the rest of the web to come back around.'],
  ] },
  { section: 'Articles', name: 'Tinker Board', address: 'https://tinkerboard.example/feed', website: 'https://tinkerboard.example/', category: 'Technology', items: [
    [0.6, 'A tiny weather station built from spare parts'],
    [3.5, 'Writing a text editor in a weekend'],
  ] },
  { section: 'Articles', name: 'Web Platform Journal', address: 'https://webplatform.example/feed', website: 'https://webplatform.example/', category: 'Technology', items: [
    [40, 'Making web apps that work offline'],
  ] },
];

/** Podcasts: [hours ago, title, minutes, summary]. */
export const SHOWS = [
  { name: 'Small Design', address: 'https://smalldesign.example/podcast.xml', website: 'https://smalldesign.example/', items: [
    [5, 'The Sidewalk Ballet', 41, 'Curb cuts, crosswalk buttons and the small pieces of design that choreograph every walk to work. We follow one block from dawn to dark and meet the people who planned every step of it.',
      ['Why the curb cut helps far more people than it was made for', 'The crosswalk button that may not do anything', 'Benches, awnings and the art of lingering', 'What a good block feels like at night']],
    [7 * 24, 'Lost in the Map Room', 38, 'How old maps got the world wrong, and why some of their mistakes are still on the map today.'],
  ] },
  { name: 'Sound Lab Radio', address: 'https://soundlab.example/podcast.xml', website: 'https://soundlab.example/', items: [
    [20, 'The Language of Bees', 52, 'Bees dance to tell each other where the flowers are. What else are they saying?'],
    [6 * 24, 'Echoes', 47, 'A story about sound, memory and the canyon that talks back.'],
  ] },
  { name: 'The Inner Voice', address: 'https://innervoice.example/podcast.xml', website: 'https://innervoice.example/', items: [
    [30, 'The Comfort of Routines', 49, 'Why small daily habits can steady us when everything else feels uncertain.'],
  ] },
];

/** YouTube channels: [hours ago, title, video id, seconds]. */
export const CHANNELS = [
  { name: 'Slow Motion Lab', channelId: 'UCdemoSlowMotionLab00001', items: [[2, 'A sunrise over the Pacific, in slow motion', 'demoSmar001', 412], [50, 'How a helicopter really flies', 'demoSmar002', 506]] },
  { name: 'Deep Field', channelId: 'UCdemoDeepField000000001', items: [[18, 'Why does ice float?', 'demoVeri001', 1103]] },
  { name: 'Nutshell Science', channelId: 'UCdemoNutshellScience001', items: [[60, 'What if the Moon were twice as close?', 'demoNuts001', 618]] },
  { name: 'Backyard Engineering', channelId: 'UCdemoBackyardEngineer01', items: [[90, 'Building the world’s gentlest egg drop', 'demoRobe001', 1288]] },
];

/** A calendar of events: [days from now, hour, title, place]. */
export const CALENDAR = { name: 'City Museum Events', address: 'https://citymuseum.example/events.ics', website: 'https://citymuseum.example/events', items: [
  [1, 19, 'Stargazing on the Museum Lawn', 'City Museum of Flight'],
  [3, 11, 'Family Day: Animals of the Night', 'Riverside Zoo'],
  [6, 14, 'Gallery talk: Pencils, pens and paper', 'City Museum of Design'],
] };

/** Tasks: title, due (days from now, or null), priority, project. */
export const TASKS = [
  { title: 'Listen to The Sidewalk Ballet on the walk home', due: 0, hour: 18, priority: 0 },
  { title: 'Send the stargazing plan to the group', due: 0, hour: 12, priority: 2, project: 'Weekend trip' },
  { title: 'Read the long walk piece', due: 1, priority: 0 },
  { title: 'Pack the binoculars', due: 2, priority: 1, project: 'Weekend trip' },
  { title: 'Renew the library card', due: 4, priority: 0 },
  { title: 'Try the offline web app tutorial', due: null, priority: 0 },
];

/** The time of day `hours` from midnight, `days` from today. @param {number} now @param {number} days @param {number} hours */
const at = (now, days, hours) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days); return d.getTime() + hours * HOUR; };

/**
 * Every change that makes the library, timed from `now`, and the keys the captures open.
 * @param {number} now
 * @param {(seed: string, kind: 'wide' | 'square') => string} picture an address for an item's picture
 */
export async function demoChanges(now, picture) {
  /** @type {any[]} */ const changes = [];
  const keys = /** @type {Record<string, string>} */ ({});
  const categories = /** @type {Record<string, string>} */ ({});
  for (const [i, name] of ['News', 'Science', 'Technology', 'Listening', 'Watching'].entries()) {
    const c = store.addCategory({ name, color: ['#4f8cff', '#2bb39a', '#b07cff', '#f0a54a', '#ef6b6b'][i], now: now - 60 * DAY });
    categories[name] = c.key;
    changes.push(...c.changes);
  }

  let n = 0;
  for (const s of SOURCES) {
    const src = await store.followSource({ section: 'Articles', kind: 'Site', name: s.name, address: s.address, website: s.website, format: 'RSS', categoryKey: categories[s.category], now: now - 20 * DAY });
    changes.push(...src.changes);
    for (const [ago, title, summary] of s.items) {
      const id = `demo-${++n}`;
      const it = await store.storeFetched({ key: src.key, section: 'Articles', categoryKey: categories[s.category] }, {
        externalId: id, title: String(title), url: `${s.website}demo/${id}`, publishedAt: now - Number(ago) * HOUR,
        summary: summary ? `<p>${summary}</p>` : null, imageUrl: picture(String(title), 'wide'), details: { WordCount: 600 + (n * 137) % 1800, HasImages: true },
      }, now);
      changes.push(it.change);
      if (n === 1) keys.article = it.key;
    }
  }

  for (const s of SHOWS) {
    const src = await store.followSource({ section: 'Podcasts', kind: 'Show', name: s.name, address: s.address, website: s.website, format: 'RSS',
      imageUrl: picture(s.name, 'square'), categoryKey: categories.Listening, now: now - 20 * DAY });
    changes.push(...src.changes);
    for (const [ago, title, minutes, summary, topics] of s.items) {
      const id = `demo-${++n}`;
      const notes = `<p>${summary}</p>${Array.isArray(topics) ? `<p>In this episode:</p><ul>${topics.map((x) => `<li>${x}</li>`).join('')}</ul><p>Produced with the help of listeners who sent us photos of their own blocks. Thank you.</p>` : ''}`;
      const it = await store.storeFetched({ key: src.key, section: 'Podcasts', categoryKey: categories.Listening }, {
        externalId: id, title: String(title), url: `${s.website}episodes/${id}`, publishedAt: now - Number(ago) * HOUR, author: s.name,
        summary: `<p>${summary}</p>`, content: notes, imageUrl: picture(s.name, 'square'),
        details: { AudioURL: `https://demo.seymourfeeds.invalid/audio/${id}.mp3`, AudioType: 'audio/mpeg', DurationSeconds: Number(minutes) * 60 },
      }, now);
      changes.push(it.change);
      keys[String(title)] = it.key;
      if (!keys.episode) keys.episode = it.key;
    }
  }

  for (const c of CHANNELS) {
    const src = await store.followSource({ section: 'Videos', kind: 'Channel', name: c.name, address: `https://www.youtube.com/feeds/videos.xml?channel_id=${c.channelId}`,
      website: `https://www.youtube.com/channel/${c.channelId}`, format: 'Atom', platform: 'YouTube', platformId: c.channelId, categoryKey: categories.Watching, now: now - 20 * DAY });
    changes.push(...src.changes);
    for (const [ago, title, id, seconds] of c.items) {
      const it = await store.storeFetched({ key: src.key, section: 'Videos', categoryKey: categories.Watching }, {
        externalId: `yt:video:${id}`, title: String(title), kind: 'Video', url: `https://www.youtube.com/watch?v=${id}`, publishedAt: now - Number(ago) * HOUR,
        imageUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        details: { Platform: 'YouTube', VideoID: id, DurationSeconds: seconds },
      }, now);
      changes.push(it.change);
      keys[String(title)] = it.key;
    }
  }

  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: CALENDAR.name, address: CALENDAR.address, website: CALENDAR.website, format: 'iCal', now: now - 20 * DAY });
  changes.push(...cal.changes);
  for (const [days, hour, title, place] of CALENDAR.items) {
    const it = await store.storeFetched({ key: cal.key, section: 'Events' }, {
      externalId: `demo-event-${++n}`, title: String(title), url: `${CALENDAR.website}/demo-${n}`, publishedAt: now - 5 * DAY, imageUrl: picture(String(title), 'wide'),
      details: { StartsAt: at(now, Number(days), Number(hour)), EndsAt: at(now, Number(days), Number(hour) + 2), Place: place },
    }, now);
    changes.push(it.change);
    keys[String(title)] = it.key;
  }

  const projects = /** @type {Record<string, string>} */ ({});
  for (const t of TASKS) {
    if (t.project && !projects[t.project]) {
      const p = store.addProject({ name: t.project, color: '#2bb39a', now: now - 3 * DAY });
      projects[t.project] = p.key;
      changes.push(...p.changes);
    }
    const task = store.addTask({ title: t.title, dueAt: t.due == null ? null : at(now, t.due, t.hour ?? 0), dueHasTime: t.hour != null, priority: t.priority,
      projectKey: t.project ? projects[t.project] : null, now: now - 2 * DAY });
    changes.push(...task.changes);
  }

  // A little history, so the library looks lived in: a few read, one saved.
  const read = changes.filter((c) => c.t === 'Posts' && c.v.Section === 'Articles' && c.v.PublishedAt < now - 20 * HOUR).map((c) => c.k);
  changes.push(...store.markRead(read, now - HOUR));
  // Half-way through an episode and a video (Continue), two more lined up (Up next), and an
  // evening out you said yes to.
  changes.push(...store.progress(keys['The Language of Bees'], 1250, now - 3 * HOUR), ...store.progress(keys['Why does ice float?'], 410, now - 20 * HOUR),
    ...store.queue(keys['The Comfort of Routines'], 'a0', now - 5 * HOUR), ...store.queue(keys['A sunrise over the Pacific, in slow motion'], 'a1', now - 4 * HOUR),
    ...store.going(keys['Stargazing on the Museum Lawn'], 'Going'));
  return { changes, keys };
}
