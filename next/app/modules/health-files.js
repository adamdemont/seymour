// Reads the files that watches, rings, phones and patient portals let you download, and turns each into the plain rows the health tools already read. All of it happens on this device. Not a module.
const MILE = 1609.344; const pad = (n) => String(n).padStart(2, '0');
const local = (ms) => { const d = new Date(ms); return { day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hm: `${pad(d.getHours())}:${pad(d.getMinutes())}` }; };
const n0 = (v) => { const x = Number(v); return v !== '' && v !== null && v !== undefined && Number.isFinite(x) ? x : null; };
const said = (t) => String(t ?? '').replace(/[,\t;\r\n]+/g, ' ').trim(); const un = (t) => String(t ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');

// ---- Zip files: watches and phones often send one
const MOST = 3e8;
/** Stops a file that turns out far bigger than it said: a small zip can hold more than any device has. */
const upTo = (most) => { let n = 0; return new TransformStream({ transform(x, c) { n += x.byteLength; if (n > most) c.error(new Error('A file in that zip is too big to open here. Unzip it first.')); else c.enqueue(x); } }); };
/** The files inside a zip: [{ name, open(most) }]. open gives a stream. Only what is read a piece at a time may ask for more than MOST. */
export async function unzip(file) {
  const tail = new DataView(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()); let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('That zip file could not be opened. It may not have finished downloading.');
  const count = tail.getUint16(e + 10, true); const size = tail.getUint32(e + 12, true); const from = tail.getUint32(e + 16, true); if (from === 0xffffffff) throw new Error('That zip is too big to open here. Unzip it first, then open the file inside.');
  const dir = new DataView(await file.slice(from, from + size).arrayBuffer()); const out = []; let p = 0;
  for (let i = 0; i < count && p + 46 <= dir.byteLength; i++) { if (dir.getUint32(p, true) !== 0x02014b50) break; const how = dir.getUint16(p + 10, true); const packed = dir.getUint32(p + 20, true); const nl = dir.getUint16(p + 28, true); const at = dir.getUint32(p + 42, true); const name = new TextDecoder().decode(new Uint8Array(dir.buffer, dir.byteOffset + p + 46, nl)); p += 46 + nl + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
    if (!name.endsWith('/') && (how === 0 || how === 8)) out.push({ name, open: async (most = MOST) => { const h = new DataView(await file.slice(at, at + 30).arrayBuffer()); const start = at + 30 + h.getUint16(26, true) + h.getUint16(28, true); const s = file.slice(start, start + packed).stream(); return how ? s.pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(upTo(most)) : s; } }); }
  return out;
}
const textOf = async (x) => new Response(await x.open()).text();

// ---- Apple Health: export.xml, read a piece at a time because it can be huge
const day1 = (t) => String(t ?? '').slice(0, 10); const time1 = (t) => { const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)$/.exec(t ?? ''); return m ? Date.parse(`${m[1]}T${m[2]}${m[3]}:${m[4]}`) : null; }; const at1 = (tag) => { const o = {}; for (const m of tag.matchAll(/([\w:]+)="([^"]*)"/g)) o[m[1]] = m[2]; return o; };
export function appleReader() {
  const o = { workouts: [], steps: new Map(), resting: new Map(), weight: new Map(), sleep: [], cur: null };
  o.tag = (name, raw) => {
    if (name === '/Workout') { o.cur = null; return; } const a = at1(raw);
    if (name === 'Workout') { const mi = n0(a.totalDistance); o.cur = { day: day1(a.startDate), type: String(a.workoutActivityType ?? '').replace('HKWorkoutActivityType', ''), min: n0(a.duration) === null ? null : a.durationUnit === 's' ? a.duration / 60 : a.durationUnit === 'hr' ? a.duration * 60 : Number(a.duration), miles: mi === null ? null : a.totalDistanceUnit === 'km' ? mi / 1.609344 : mi, hr: null }; o.workouts.push(o.cur); if (/\/>$/.test(raw)) o.cur = null; return; }
    if (name === 'WorkoutStatistics' && o.cur) { if (/HeartRate$/.test(a.type) && n0(a.average)) o.cur.hr = Math.round(a.average); if (/Distance/.test(a.type) && n0(a.sum) && !o.cur.miles) o.cur.miles = a.unit === 'km' ? a.sum / 1.609344 : a.unit === 'm' ? a.sum / MILE : Number(a.sum); return; }
    if (name !== 'Record') return; const v = n0(a.value); const d = day1(a.startDate);
    if (a.type === 'HKQuantityTypeIdentifierStepCount' && v) { const by = o.steps.get(d) ?? new Map(); by.set(a.sourceName, (by.get(a.sourceName) ?? 0) + v); o.steps.set(d, by); } else if (a.type === 'HKQuantityTypeIdentifierRestingHeartRate' && v) o.resting.set(d, Math.round(v)); else if (a.type === 'HKQuantityTypeIdentifierBodyMass' && v) o.weight.set(d, Math.round((/kg/i.test(a.unit) ? v * 2.2046226 : v) * 10) / 10); else if (a.type === 'HKCategoryTypeIdentifierSleepAnalysis') o.sleep.push({ from: time1(a.startDate), to: time1(a.endDate), kind: String(a.value).replace('HKCategoryValueSleepAnalysis', ''), who: a.sourceName });
  };
  return o;
}
export async function readApple(stream, tell = () => {}) {
  const o = appleReader(); const dec = new TextDecoder(); let rest = ''; let seen = 0; let next = 5e7; const rd = stream.getReader();
  for (;;) { const { done, value } = await rd.read(); rest += done ? dec.decode() : dec.decode(value, { stream: true }); let last = 0; for (const m of rest.matchAll(/<(\/?[A-Za-z]+)\b[^>]*>/g)) { if (m[1] === 'Record' || m[1] === 'Workout' || m[1] === '/Workout' || m[1] === 'WorkoutStatistics') o.tag(m[1], m[0]); last = m.index + m[0].length; } rest = rest.slice(last).slice(-100000); if (done) break; seen += value.length; if (seen > next) { tell(`Read ${Math.round(seen / 1e6)} MB so far...`); next += 5e7; } }
  return o;
}

// ---- FIT files, the small ones watches and bike computers write
const SPORT = { 0: 'Other', 1: 'Running', 2: 'Cycling', 4: 'Other', 5: 'Swimming', 10: 'Strength', 11: 'Walking', 15: 'Rowing', 17: 'Hiking' };
/** What a FIT file holds: { sport, start, secs, meters, hr, pts: [{ time, lat, lon, ele, hr }] }. */
export function readFit(buf) {
  const v = new DataView(buf); if (v.byteLength < 14 || String.fromCharCode(v.getUint8(8), v.getUint8(9), v.getUint8(10), v.getUint8(11)) !== '.FIT') throw new Error('That is not a FIT file.');
  let p = v.getUint8(0); const end = Math.min(v.byteLength, p + v.getUint32(4, true)); const defs = {}; const pts = []; let ses = null; let clock = 0; const SIZE = { 0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 4, 6: 4, 7: 1, 8: 4, 9: 8, 10: 1, 11: 2, 12: 4, 13: 1, 14: 8, 15: 8, 16: 8 };
  const read = (at, f, le) => { const t = f.type & 31; if (f.size < (SIZE[t] ?? 1)) return null; const [x, bad] = t === 1 ? [v.getInt8(at), 127] : t === 3 ? [v.getInt16(at, le), 32767] : t === 4 || t === 11 ? [v.getUint16(at, le), t === 4 ? 65535 : 0] : t === 5 ? [v.getInt32(at, le), 2147483647] : t === 6 || t === 12 ? [v.getUint32(at, le), t === 6 ? 4294967295 : 0] : t === 8 ? [v.getFloat32(at, le), NaN] : t === 7 ? [null, null] : [v.getUint8(at), 255]; return x === bad || Number.isNaN(x) ? null : x; };
  while (p < end) {
    const h = v.getUint8(p++); const id = h & 128 ? (h >> 5) & 3 : h & 15;
    if (!(h & 128) && h & 64) { const le = v.getUint8(p + 1) === 0; const d = { le, num: v.getUint16(p + 2, le), fields: [], extra: 0 }; const n = v.getUint8(p + 4); p += 5; for (let i = 0; i < n; i++) { d.fields.push({ num: v.getUint8(p), size: v.getUint8(p + 1), type: v.getUint8(p + 2) }); p += 3; } if (h & 32) { const m = v.getUint8(p++); for (let i = 0; i < m; i++) { d.extra += v.getUint8(p + 1); p += 3; } } defs[id] = d; continue; }
    const d = defs[id]; if (!d) throw new Error('That FIT file is damaged.'); const o = {}; for (const f of d.fields) { if (p + f.size > v.byteLength) break; if (d.num === 20 || d.num === 18) o[f.num] = read(p, f, d.le); p += f.size; } p += d.extra;
    if (h & 128) { const t = h & 31; clock += (t - (clock & 31) + 32) & 31; o[253] = clock; } else if (o[253]) clock = o[253]; const ms = o[253] ? (o[253] + 631065600) * 1000 : null; const deg = (x) => (x === null || x === undefined ? null : (x * 180) / 2 ** 31);
    if (d.num === 20) { const alt = o[78] ?? o[2]; pts.push({ time: ms, lat: deg(o[0]), lon: deg(o[1]), ele: alt === null || alt === undefined ? null : alt / 5 - 500, hr: o[3] ?? null }); } else if (d.num === 18 && !ses) ses = { sport: SPORT[o[5]] ?? 'Other', start: o[2] ? (o[2] + 631065600) * 1000 : null, secs: o[7] ? o[7] / 1000 : null, meters: o[9] ? o[9] / 100 : null, hr: o[16] ?? null };
  }
  return { sport: ses?.sport ?? 'Other', start: ses?.start ?? pts[0]?.time ?? null, secs: ses?.secs ?? (pts.length > 1 ? (pts.at(-1).time - pts[0].time) / 1000 : null), meters: ses?.meters ?? null, hr: ses?.hr ?? null, pts };
}
/** A TCX file, the older Garmin kind. */
export function readTcx(text) {
  const one = (t, re) => re.exec(t)?.[1] ?? null; const pts = [...text.matchAll(/<Trackpoint>([\s\S]*?)<\/Trackpoint>/g)].map(([, t]) => ({ time: Date.parse(one(t, /<Time>([^<]+)/) ?? '') || null, lat: n0(one(t, /<LatitudeDegrees>([^<]+)/)), lon: n0(one(t, /<LongitudeDegrees>([^<]+)/)), ele: n0(one(t, /<AltitudeMeters>([^<]+)/)), hr: n0(one(t, /<HeartRateBpm[^>]*>\s*<Value>(\d+)/)) }));
  const add = (re) => { const l = [...text.matchAll(re)].map((m) => Number(m[1])).filter(Number.isFinite); return l.length ? l.reduce((a, x) => a + x, 0) : null; }; const laps = text.replace(/<Track>[\s\S]*?<\/Track>/g, ''); const beats = pts.map((x) => x.hr).filter(Boolean); const sp = one(text, /<Activity\s+Sport="([^"]+)"/);
  return { sport: sp === 'Biking' ? 'Cycling' : sp ?? 'Other', start: Date.parse(one(text, /<Id>([^<]+)/) ?? '') || pts[0]?.time || null, secs: add(/<TotalTimeSeconds>([^<]+)/g) ?? (pts.length > 1 ? (pts.at(-1).time - pts[0].time) / 1000 : null), meters: laps ? [...laps.matchAll(/<DistanceMeters>([^<]+)/g)].reduce((a, m) => a + Number(m[1]), 0) || null : null, hr: beats.length ? Math.round(beats.reduce((a, x) => a + x, 0) / beats.length) : null, pts };
}
/** The same words a GPX file has, so one tool reads them all. */
export const asGpx = (a, name = null) => `<gpx><trk>${name ? `<name>${said(name).replace(/[<&>]/g, ' ')}</name>` : ''}<type>${a.sport}</type><trkseg>${a.pts.filter((p) => p.lat !== null && p.lon !== null).map((p) => `<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${p.ele === null ? '' : `<ele>${p.ele.toFixed(1)}</ele>`}${p.time ? `<time>${new Date(p.time).toISOString()}</time>` : ''}${p.hr ? `<hr>${p.hr}</hr>` : ''}</trkpt>`).join('\n')}</trkseg></trk></gpx>`;
const bare = (f) => f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
export async function routeFile(f) {
  if (/\.zip$/i.test(f.name)) { const x = (await unzip(f)).find((y) => /\.(fit|tcx|gpx)$/i.test(y.name)); if (!x) throw new Error('There is no route in that zip. Look for one ending in .fit, .tcx or .gpx.'); return routeFile(new File([await new Response(await x.open()).arrayBuffer()], x.name.split('/').pop())); }
  if (/\.fit$/i.test(f.name)) { const a = readFit(await f.arrayBuffer()); if (!a.pts.some((p) => p.lat !== null)) throw new Error('That one has no map in it, as an indoor workout does. Open it under Bring in watch history.'); return asGpx(a, bare(f)); } const t = await f.text(); if (/<TrainingCenterDatabase/.test(t)) { const a = readTcx(t); if (!a.pts.some((p) => p.lat !== null)) throw new Error('That one has no map in it. Open it under Bring in watch history.'); return asGpx(a, bare(f)); } if (!/<trkpt\b/.test(t)) throw new Error('No route was found in that file. Use a GPX, TCX or FIT file.'); return t;
}

// ---- Workouts, steps and weight, as rows
const HEAD = 'date,type,minutes,miles,heart rate'; const line = (x) => [x.day, x.type, x.min === null ? '' : Math.round(x.min * 10) / 10, x.miles ? Math.round(x.miles * 100) / 100 : '', x.hr ?? ''].join(',');
const oneRow = (a) => { if (!a.start || !a.secs) throw new Error('That file has no start time or length in it.'); return `${HEAD}\n${line({ day: local(a.start).day, type: a.sport, min: a.secs / 60, miles: a.meters ? a.meters / MILE : null, hr: a.hr })}`; };
export function appleRows(o) {
  const days = [...new Set([...o.steps.keys(), ...o.resting.keys(), ...o.weight.keys()])].sort(); const most = (m) => (m ? Math.round(Math.max(...m.values())) : null);
  return [HEAD, ...o.workouts.filter((w) => w.min !== null).map(line), ...days.flatMap((d) => [...(o.steps.has(d) ? [`${d},Steps,${most(o.steps.get(d))}`] : []), ...(o.resting.has(d) ? [`${d},Resting heart rate,${o.resting.get(d)}`] : []), ...(o.weight.has(d) ? [`${d},Weight in pounds,${o.weight.get(d)}`] : [])])].join('\n');
}
const cells = (l, by) => { const out = []; let c = ''; let q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === by && !q) { out.push(c.trim()); c = ''; } else c += ch; } out.push(c.trim()); return out; };
export const table = (text) => { const l = text.replace(/^\ufeff/, '').split(/\r?\n/).filter((x) => x.trim()); const by = [',', ';', '\t'].map((c) => [c, cells(l[0] ?? '', c).length]).sort((a, b) => b[1] - a[1])[0][0]; const head = cells(l[0] ?? '', by).map((x) => x.toLowerCase()); return { head, rows: l.slice(1).map((x) => cells(x, by)) }; };
const mins = (t) => { const x = String(t ?? ''); if (/:/.test(x)) { const p = x.split(':').map(Number); return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p[0] + p[1] / 60; } return n0(x); };
const dayIn = (t) => { const iso = /^(\d{4}-\d\d-\d\d)/.exec(t ?? ''); if (iso) return iso[1]; const ms = Date.parse(t ?? ''); return Number.isFinite(ms) ? local(ms).day : null; };
/** A spreadsheet from Garmin Connect or Strava, whose columns have their own names. Anything else goes through as it is. */
export function workoutTable(text) {
  const { head, rows } = table(text); const col = (...n) => head.findIndex((h) => n.includes(h)); const c = { d: col('activity date', 'date', 'start time'), t: col('activity type', 'type', 'sport'), s: col('elapsed time', 'time', 'duration'), m: col('moving time'), mi: col('distance'), h: col('avg hr', 'average heart rate') };
  const strava = head.includes('activity id'); const garmin = head.includes('activity type') && !strava; if (!strava && !garmin) return text;
  return [HEAD, ...rows.map((r) => ({ day: dayIn(r[c.d]), type: said(r[c.t]), min: strava ? (n0(r[c.m] ?? '') ?? n0(r[c.s])) / 60 : mins(r[c.s]), miles: strava ? (n0(r[c.mi]) ?? 0) / 1.609344 : n0(String(r[c.mi] ?? '').replace(/,/g, '')), hr: n0(r[c.h]) ? Math.round(r[c.h]) : null })).filter((x) => x.day && x.min).map(line)].join('\n');
}
export async function workoutFile(f, tell) {
  if (/\.zip$/i.test(f.name)) { const l = await unzip(f); const x = l.find((y) => /(^|\/)export\.xml$/i.test(y.name)); if (x) return appleRows(await readApple(await x.open(Infinity), tell)); const c = l.find((y) => /activities\.csv$/i.test(y.name)); if (c) return workoutTable(await textOf(c)); const one = l.filter((y) => /\.(fit|tcx)$/i.test(y.name)); if (one.length) { const out = [HEAD]; for (const y of one.slice(0, 400)) try { out.push((await workoutFile(new File([await new Response(await y.open()).arrayBuffer()], y.name))).split('\n')[1]); } catch { /* one damaged file does not stop the rest */ } return out.join('\n'); } throw new Error('No workouts were found in that zip. Open the export from Apple Health, Garmin or Strava.'); }
  if (/\.xml$/i.test(f.name)) return appleRows(await readApple(f.stream(), tell)); if (/\.fit$/i.test(f.name)) return oneRow(readFit(await f.arrayBuffer())); const t = await f.text(); return /<TrainingCenterDatabase/.test(t) ? oneRow(readTcx(t)) : workoutTable(t);
}

// ---- Nights
const SLEEP = 'date,asleep,awake,light,deep,dream'; const night = (from, to, l, d, r) => { const a = local(from); const b = local(to); return [b.day, a.hm, b.hm, l ?? '', d ?? '', r ?? ''].join(','); };
const real = (n) => (n === null || n === undefined ? '' : Math.round(n));
/** Apple writes every stretch by itself. Stretches less than 90 minutes apart are one night, and only one device's are counted. */
export function appleNights(l) {
  const ok = l.filter((x) => x.from && x.to > x.from && /Asleep/.test(x.kind)); const by = new Map(); for (const x of ok) by.set(x.who, [...(by.get(x.who) ?? []), x]); const score = (v) => v.filter((x) => /Deep|REM|Core/.test(x.kind)).length * 1000 + v.length; const best = [...by.values()].sort((a, b) => score(b) - score(a))[0] ?? []; const runs = []; for (const x of best.sort((a, b) => a.from - b.from)) { const r = runs.at(-1); if (r && x.from - r.to < 90 * 6e4) { r.to = Math.max(r.to, x.to); r.l.push(x); } else runs.push({ from: x.from, to: x.to, l: [x] }); }
  const days = new Map(); for (const r of runs) { const d = local(r.to).day; if (r.to - r.from > 2 * 36e5 && (!days.has(d) || days.get(d).to - days.get(d).from < r.to - r.from)) days.set(d, r); } const sum = (r, re) => { const x = r.l.filter((y) => re.test(y.kind)); return x.length ? Math.round(x.reduce((a, y) => a + (y.to - y.from) / 6e4, 0)) : ''; }; return [SLEEP, ...[...days.values()].map((r) => night(r.from, r.to, sum(r, /Core/), sum(r, /Deep/), sum(r, /REM/)))].join('\n');
}
/** Fitbit and Garmin send lists like these. */
export function jsonNights(j) {
  const l = Array.isArray(j) ? j : Array.isArray(j?.sleep) ? j.sleep : []; const out = [];
  for (const x of l) { if (x?.startTime && x.endTime && (x.levels || x.minutesAsleep !== undefined)) { if (x.mainSleep === false) continue; const s = x.levels?.summary ?? {}; const a = Date.parse(x.startTime); const b = Date.parse(x.endTime); if (a && b) out.push(night(a, b, real(s.light?.minutes), real(s.deep?.minutes), real(s.rem?.minutes))); } else if (x?.sleepStartTimestampGMT && x.sleepEndTimestampGMT) { const gmt = (t) => (typeof t === 'number' ? t : Date.parse(/z$|[+-]\d\d:?\d\d$/i.test(t) ? t : `${t.replace(/\.0$/, '')}Z`)); const a = gmt(x.sleepStartTimestampGMT); const b = gmt(x.sleepEndTimestampGMT); const m = (n) => (n0(n) === null ? '' : Math.round(n / 60)); if (a && b) out.push(night(a, b, m(x.lightSleepSeconds), m(x.deepSleepSeconds), m(x.remSleepSeconds))); } }
  return out.length ? [SLEEP, ...out].join('\n') : null;
}
/** An Oura spreadsheet: bedtime start and end, and stages in seconds. */
export function sheetNights(text) {
  const { head, rows } = table(text); const col = (re) => head.findIndex((h) => re.test(h)); const c = { a: col(/bedtime.?start/), b: col(/bedtime.?end/), l: col(/light.?sleep.?duration/), d: col(/deep.?sleep.?duration/), r: col(/rem.?sleep.?duration/), t: col(/^type$/) }; if (c.a < 0 || c.b < 0) return text; const m = (x) => (n0(x) === null ? '' : Math.round(x / 60));
  return [SLEEP, ...rows.filter((r) => c.t < 0 || !r[c.t] || r[c.t] === 'long_sleep').map((r) => [Date.parse(r[c.a]), Date.parse(r[c.b]), r]).filter(([a, b]) => a && b).map(([a, b, r]) => night(a, b, m(r[c.l]), m(r[c.d]), m(r[c.r])))].join('\n');
}
export async function sleepFile(f, tell) {
  const plain = (t) => { if (/^\s*[[{]/.test(t)) { let j; try { j = JSON.parse(t); } catch { throw new Error('That file is damaged or cut short.'); } const n = jsonNights(j); if (!n) throw new Error('No nights were found in that file.'); return n; } return sheetNights(t); };
  if (/\.zip$/i.test(f.name)) { const l = await unzip(f); const x = l.find((y) => /(^|\/)export\.xml$/i.test(y.name)); if (x) return appleNights((await readApple(await x.open(Infinity), tell)).sleep); const some = l.filter((y) => /sleep[^/]*\.(json|csv)$/i.test(y.name) && !/score|profile/i.test(y.name)); const out = []; for (const y of some.slice(0, 200)) try { const t = plain(await textOf(y)); if (t.startsWith(SLEEP)) out.push(...t.split('\n').slice(1)); } catch { /* a file with no nights in it */ } if (!out.length) throw new Error('No nights were found in that zip.'); return [SLEEP, ...new Set(out)].join('\n'); }
  if (/\.xml$/i.test(f.name)) return appleNights((await readApple(f.stream(), tell)).sleep); return plain(await f.text());
}

// ---- C-CDA, the XML health summary a portal gives, as the FHIR records the import tool reads
/** A small XML reader: { name, at, kids, text }. Names lose their prefix. */
export function xml(text) {
  const root = { name: '', at: {}, kids: [], text: '' }; const up = [root]; const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(text))) { const cur = up.at(-1); if (m[1] !== undefined) cur.text += m[1]; else if (m[2]) { if (up.length > 1) up.pop(); } else if (m[3]) { const n = { name: m[3].replace(/^.*:/, ''), at: {}, kids: [], text: '' }; for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) n.at[a[1].replace(/^(?!xsi:).*:/, '')] = un(a[2] ?? a[3]); cur.kids.push(n); if (!m[5]) up.push(n); } else if (m[6]) cur.text += un(m[6]); }
  return root;
}
const kid = (n, ...path) => path.reduce((x, k) => x?.kids.find((y) => y.name === k), n); const every = (n, name, out = []) => { for (const k of n?.kids ?? []) { if (k.name === name) out.push(k); every(k, name, out); } return out; }; const words = (n) => (n ? `${n.text} ${n.kids.map(words).join(' ')}`.replace(/\s+/g, ' ').trim() : '');
const when = (t) => { const m = /^(\d{4})(\d\d)?(\d\d)?/.exec(t ?? ''); return m ? [m[1], m[2], m[3]].filter(Boolean).join('-') : null; };
export function ccda(text) {
  const doc = xml(text); if (!every(doc, 'ClinicalDocument').length) throw new Error('That XML file is not a health summary (C-CDA).'); const out = []; const ids = new Map(); const walk = (n) => { if (n.at.ID) ids.set(n.at.ID, words(n)); n.kids.forEach(walk); }; walk(doc);
  const label = (c) => { if (!c) return null; const ref = kid(c, 'originalText', 'reference')?.at.value?.replace('#', ''); const t = ids.get(ref) ?? words(kid(c, 'originalText')); return (c.at.displayName ?? kid(c, 'translation')?.at.displayName ?? t) || null; }; const codes = (c) => [c, ...every(c, 'translation')].filter((x) => x?.at.code).map((x) => ({ code: x.at.code, system: x.at.codeSystemName })); const eff = (n) => { const e = kid(n, 'effectiveTime'); return when(e?.at.value ?? kid(e, 'low')?.at.value); };
  const icd = (l) => [...l].sort((a, b) => Number(/icd.?-?10/i.test(b.system ?? '')) - Number(/icd.?-?10/i.test(a.system ?? '')));
  for (const s of every(doc, 'section')) {
    const code = kid(s, 'code')?.at.code; const rows = s.kids.filter((k) => k.name === 'entry');
    if (code === '11450-4') for (const o of rows.flatMap((e) => every(e, 'observation'))) { const v = kid(o, 'value'); const n = label(v); if (n && /^(CD|CE)$/.test(v.at['xsi:type'] ?? 'CD') && !/^(active|inactive|resolved|completed)$/i.test(n) && kid(o, 'code')?.at.code !== '33999-4') out.push({ resourceType: 'Condition', code: { text: n, coding: icd(codes(v)) }, onsetDateTime: eff(o) }); }
    else if (code === '48765-2') for (const o of rows.flatMap((e) => every(e, 'participant'))) { const e = kid(o, 'participantRole', 'playingEntity'); const n = label(kid(e, 'code')) ?? (words(kid(e, 'name')) || null); if (n) out.push({ resourceType: 'AllergyIntolerance', code: { text: n } }); }
    else if (code === '10160-0') for (const o of rows.flatMap((e) => every(e, 'manufacturedMaterial'))) { const n = label(kid(o, 'code')) ?? (words(kid(o, 'name')) || null); if (n) out.push({ resourceType: 'MedicationStatement', medicationCodeableConcept: { text: n } }); }
    else if (code === '11369-6') for (const o of rows.flatMap((e) => every(e, 'substanceAdministration'))) { if (o.at.negationInd === 'true') continue; const m = every(o, 'manufacturedMaterial')[0]; const n = label(kid(m, 'code')); if (n) out.push({ resourceType: 'Immunization', vaccineCode: { text: n }, occurrenceDateTime: eff(o), lotNumber: words(kid(m, 'lotNumberText')) || undefined }); }
    else if (code === '30954-2' || code === '8716-3') for (const o of rows.flatMap((e) => every(e, 'observation'))) { const v = kid(o, 'value'); const n = label(kid(o, 'code')); const val = n0(v?.at.value); if (!n) continue; const r = every(o, 'referenceRange').map((x) => every(x, 'value')[0]).find(Boolean); const lim = (k) => { const x = n0(kid(r, k)?.at.value); return x === null ? undefined : { value: x }; }; out.push({ resourceType: 'Observation', code: { text: n, coding: codes(kid(o, 'code')) }, effectiveDateTime: eff(o), ...(val === null ? {} : { valueQuantity: { value: val, unit: v.at.unit } }), ...(r ? { referenceRange: [{ low: lim('low'), high: lim('high') }] } : {}) }); }
  }
  const seen = new Set(); const l = out.filter((x) => { const k = JSON.stringify(x); if (seen.has(k)) return false; seen.add(k); return true; }); if (!l.length) throw new Error('That health summary has no list this tool can read.'); return JSON.stringify({ resourceType: 'Bundle', type: 'collection', entry: l.map((resource) => ({ resource })) }, null, 1);
}
export async function recordsFile(f) {
  if (/\.pdf$/i.test(f.name)) throw new Error('A PDF is a picture of a page. Keep it under Files, and ask the portal for the "health summary" or "C-CDA" download to bring in the lists.');
  if (/\.zip$/i.test(f.name)) { const l = await unzip(f); const some = l.filter((y) => /\.(xml|json)$/i.test(y.name) && !/metadata|stylesheet/i.test(y.name)); const all = []; for (const y of some.slice(0, 60)) try { all.push(...JSON.parse(anyRecords(await textOf(y))).entry); } catch { /* not a health list */ } if (!all.length) throw new Error('No health summary was found in that zip.'); const seen = new Set(); return JSON.stringify({ resourceType: 'Bundle', type: 'collection', entry: all.filter((x) => { const k = JSON.stringify(x.resource); if (seen.has(k)) return false; seen.add(k); return true; }) }, null, 1); } return anyRecords(await f.text());
}
/** FHIR goes through as it is. XML is turned into it. */
export function anyRecords(text) { const t = String(text ?? '').replace(/^\ufeff/, '').trim(); if (t.startsWith('<')) return ccda(t); const j = JSON.parse(t); return j.resourceType === 'Bundle' ? t : JSON.stringify({ resourceType: 'Bundle', entry: [{ resource: j }] }); }
