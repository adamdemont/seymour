// The photo and file parts of the home and money tools: a barcode read from a photo, photos kept with a place, a pet, a crash or a job, and one PDF to send. Not a module.
import { html, app, go, link, Icon, saveFile, toast, useEffect, useRef, useState } from '../ui/base.js';
import { clock, today } from '../core/dates.js';
import { maskNumbers } from '../core/hints.js';
import { saveFrom } from '../core/query.js';
import { AddPhoto, BigPhotos, Compare, photoLabel, real, row, useAwake } from './health-live.js';
import { Camera, ScanCode, mayUse, whyNot, wordsIn } from '../ui/capture.js';
import { dotMap, wayTo } from './live-fun.js';
import { shrink } from './live-more.js';
import { homePlace } from './weather.js';
import { locate } from '../live/look-home-places.js';
import { JoinFiles, heldFiles } from './join-files.js';

const pad = 'padding:.4rem .8rem;white-space:normal';
const dayOf = (a) => a.DocumentDate ?? a.TakenAt ?? a.CreatedAt;
const seen = (a) => ({ a, day: String(dayOf(a) ?? ''), label: photoLabel(dayOf(a), a.Name) });
const photosOf = (s, table, key) => (key ? real(s.where('Attachments', { EntityType: table, EntityKey: key }).map(seen)) : []);
const about = (table, key, code) => ({ EntityType: table, EntityKey: key, ModuleCode: code, IsSensitive: 0, DocumentDate: today() });
const filesOf = (l) => heldFiles(l.map((a) => ({ table: 'Attachments', id: a.ID })));
/** Photos kept with one row, biggest first, and the button that adds one. */
const album = (s, code, table, x, name, label) => ({ pictureName: label, picture: html`<${BigPhotos} key=${x.ID} photos=${photosOf(s, table, x.Key).reverse()} none="No photos here yet." add=${html`<${AddPhoto} name=${name} label=${label} about=${about(table, x.Key, code)} />`} />` });

/** Opens the box, bin or thing a printed Seymour label belongs to. */
const openLabel = (t) => { const w = /^(.+), box (\d+)$/.exec(t); const b = w && app.store.where('MovingBoxes', (x) => String(x.BoxNumber) === w[2] && app.store.get('Moves', x.MoveID)?.Name === w[1])[0]; if (b) { go(link.row('MovingBoxes', b)); return; } const m = /#(r-(\w+)-(.+))$/.exec(t); if (!m) { toast('That is not a Seymour label.'); return; } const r = app.store.tables.has(m[2]) && (/^\d+$/.test(m[3]) ? app.store.get(m[2], Number(m[3])) : app.store.byKey(m[2], decodeURIComponent(m[3]))); if (!r) { toast('That label is from another library, or its record is gone.'); return; } go(link.row(m[2], r)); };
const labelScan = { pictureName: 'Scan a label', picture: html`<div style=${pad}><${ScanCode} kind="label" onCode=${openLabel} /></div>` };

/** The flyer as one picture: big words, the photo, then the rest. */
function Flyer({ text, photo, name, add }) {
  const ref = useRef(); const [ok, setOk] = useState(!photo); const [head, ...rest] = text.split('\n').filter(Boolean);
  useEffect(() => {
    let off = false; const draw = (im) => {
      const c = ref.current; if (!c || off) return; c.width = 1275; c.height = 1650; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1275, 1650); x.fillStyle = '#b00020'; x.fillRect(0, 0, 1275, 210); x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = 'bold 150px system-ui, sans-serif'; x.fillText(head, 637, 158, 1200); let y = 250;
      if (im) { const k = Math.min(1100 / im.naturalWidth, 720 / im.naturalHeight); const [w, h] = [im.naturalWidth * k, im.naturalHeight * k]; x.drawImage(im, 637 - w / 2, y, w, h); y += h + 40; }
      x.fillStyle = '#111'; let size = 58; const wrap = () => rest.flatMap((l) => { x.font = `bold ${size}px system-ui, sans-serif`; const out = []; let cur = ''; for (const w of l.split(' ')) { const n = cur ? `${cur} ${w}` : w; if (cur && x.measureText(n).width > 1140) { out.push(cur); cur = w; } else cur = n; } return [...out, cur]; }); let l = wrap(); while (l.length * size * 1.3 > 1610 - y && size > 26) { size -= 2; l = wrap(); }
      l.forEach((t, i) => x.fillText(t, 637, y + size + i * size * 1.3)); setOk(true);
    };
    if (!photo) { draw(null); return () => { off = true; }; } const im = new Image(); im.onload = () => draw(im); im.onerror = () => draw(null); im.src = photo; return () => { off = true; };
  }, [text, photo]);
  const save = () => ref.current.toBlob((b) => { if (b) saveFile(name, b); else toast('This browser would not make the picture.'); }, 'image/png');
  return html`<div style="padding:.6rem .8rem;white-space:normal"><canvas ref=${ref} role="img" aria-label=${`The flyer. ${text.replace(/\n+/g, '. ')}`} style="width:min(100%,20rem);border:1px solid var(--line);display:block"></canvas><div style=${row}><button type="button" class="primary" disabled=${!ok} onClick=${save}><${Icon} name="download" size=${17} />Save the flyer</button>${add}</div></div>`;
}

/** The photo walk that is open now, one stop at a time. */
function Walk({ s, walk }) {
  const items = s.where('InspectionItems', { PropertyInspectionID: walk.ID }).sort((a, b) => (a.SortOrder ?? 0) - (b.SortOrder ?? 0)); const left = items.filter((i) => !i.DoneAt && !i.IsSkipped); const end = () => ({ table: 'PropertyInspections', id: walk.ID, set: { FinishedAt: clock.now() } });
  const put = (name, rows) => { saveFrom(app.store, { name }, rows); app.redraw(); };
  return html`<div style="padding:.6rem .8rem;white-space:normal"><p>${left.length ? `${items.length - left.length} of ${items.length} stops done. Next: ${left[0].ItemText}` : 'Every stop is done.'}</p><ol class="rows">${items.map((i) => { const p = s.get('Attachments', i.AttachmentID); const pic = p && real([seen(p)])[0]; return html`<li class="row" key=${i.ID}><span class="rmain"><span class="rt" style="white-space:normal">${i.ItemText}</span><small>${i.IsSkipped ? 'Skipped' : i.DoneAt ? 'Done' : 'Not yet'}</small></span>${pic && html`<img src=${pic.a.FileURL} alt=${i.ItemText} style="width:4rem;height:4rem;object-fit:cover;border-radius:10px" />`}<${AddPhoto} name=${i.ItemText.split(':')[0]} label=${pic ? 'Another' : 'Photo'} about=${about('PropertyInspections', walk.Key, 'D06')} rows=${() => [{ table: 'InspectionItems', id: i.ID, set: { AttachmentID: '@0', PhotoTakenAt: clock.now(), DoneAt: clock.now(), IsSkipped: 0 } }, ...(left.every((x) => x.ID === i.ID) ? [end()] : [])]} />${!i.DoneAt && !i.IsSkipped && html`<button type="button" class="tiny" aria-label=${`Skip ${i.ItemText}`} onClick=${() => put('Skip a stop', [{ table: 'InspectionItems', id: i.ID, set: { IsSkipped: 1 } }])}>Skip</button>`}</li>`; })}</ol>${!walk.FinishedAt && html`<div style=${row}><button type="button" class="primary" onClick=${() => put('Finish the photo walk', [end()])}>Finish the walk</button></div>`}</div>`;
}

/** The photo for one step of a how-to page, and the button that adds one. */
function StepPhoto({ s, a, step, n }) {
  const p = step && real([s.get('Attachments', step.AttachmentID)].filter(Boolean).map(seen))[0]; const rest = photosOf(s, 'Articles', a.Key).filter((x) => x.a.ID !== p?.a.ID);
  return html`<div style=${pad}>${p ? html`<img src=${p.a.FileURL} alt=${`Step ${n}: ${step.StepText}`} style="width:min(100%,26rem);border-radius:14px;display:block" />` : html`<p style="margin:.3rem 0;color:var(--muted)">${step ? `No photo for step ${n} yet.` : 'No photos on this page yet.'}</p>`}<div style=${row}><${AddPhoto} name=${`${a.Title}, step ${n}`} label=${p ? 'Use another photo' : step ? `Add a photo of step ${n}` : 'Add a photo'} about=${about('Articles', a.Key, 'B03')} rows=${() => (step ? [{ table: 'ArticleSteps', id: step.ID, set: { AttachmentID: '@0' } }] : [])} /></div>${rest.length > 0 && html`<div style=${row}>${rest.slice(-6).map((x) => html`<img src=${x.a.FileURL} alt=${x.a.Name} style="height:6rem;border-radius:10px" />`)}</div>`}</div>`;
}
export const stepPhoto = (s, a, steps, done) => { const at = Math.min(done, Math.max(0, steps.length - 1)); return { pictureName: steps.length ? `Step ${at + 1} in a photo` : 'Photos', picture: html`<${StepPhoto} key=${`${a.ID}|${at}`} s=${s} a=${a} step=${steps[at]} n=${at + 1} />` }; };

/** Each time someone saw the pet: written down in a press, and drawn around where it was last seen when the spot is known. */
function Seen({ s, pet }) {
  const [text, setText] = useState(''); const [spot, setSpot] = useState(null); const [busy, setBusy] = useState(false);
  const rep = s.where('LostFoundReports', (r) => r.PetID === pet.ID && ['Looking', 'Sighted'].includes(r.Status)).sort((x, y) => (y.LastSeenAt ?? 0) - (x.LastSeenAt ?? 0))[0]; const l = rep ? s.where('LostFoundPosts', { LostFoundReportID: rep.ID, EntryKind: 'Sighting' }).sort((x, y) => x.HappenedAt - y.HappenedAt) : []; const home = homePlace(s); const from = rep?.Latitude ? { ...rep, name: 'where you last saw them' } : { ...home, name: 'home' };
  const map = dotMap(l.map((x, i) => { const w = wayTo(from, x); return { name: `${i + 1}. ${x.WhereText ?? 'Seen'}`, miles: w?.miles ?? NaN, deg: w?.deg ?? NaN, on: i === l.length - 1 }; }), { center: from.name });
  const here = async () => { setBusy(true); try { const p = await locate(); setSpot({ Latitude: Number(p.lat.toFixed(5)), Longitude: Number(p.lon.toFixed(5)) }); } catch (e) { toast(e.message); } setBusy(false); };
  const keep = () => { const now = clock.now(); saveFrom(app.store, { name: 'Keep a sighting' }, [rep ? { table: 'LostFoundReports', id: rep.ID, set: { Status: 'Sighted' } } : { table: 'LostFoundReports', set: { ReportKind: 'Lost pet', PetID: pet.ID, Description: [pet.Name, pet.ColorText].filter(Boolean).join(', '), LastSeenAt: now, PlaceText: text || null, Status: 'Sighted' } }, { table: 'LostFoundPosts', set: { LostFoundReportID: rep ? rep.ID : '@0', EntryKind: 'Sighting', WhereText: text.trim() || 'Where I stood', HappenedAt: now, ...(spot ?? {}) } }]); setText(''); setSpot(null); toast('Sighting kept.', { undo: true }); app.redraw(); };
  return html`<div style=${pad}><h2 style="margin:.6rem 0 .2rem;font-size:1.05rem">Someone saw ${pet.Name}</h2>${map}${map && html`<p style="margin:.2rem 0;color:var(--muted)">Up is north. The square is ${from.name}, and the filled dot is the newest.</p>`}${l.length > 0 && html`<ol style="margin:.3rem 0;padding-left:1.3rem">${l.map((x) => html`<li>${x.WhereText}, ${photoLabel(x.HappenedAt, clockText(x.HappenedAt))}</li>`)}</ol>`}<label class="fld"><span>Where</span><input value=${text} onInput=${(e) => setText(e.target.value)} placeholder="Behind the library" /></label><div style=${row}><button type="button" disabled=${busy} onClick=${here}>${spot ? 'Spot marked for the map' : busy ? 'Finding the spot...' : 'I am standing there'}</button><button type="button" disabled=${!text.trim() && !spot} onClick=${keep}>Keep the sighting</button></div></div>`;
}
const clockText = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const MOST = 96;
/** Photos of one experiment, played one after another, and a camera that takes one every few minutes while this page stays open. It is on only for each picture. */
function LapsePhotos({ s, x }) {
  const l = s.where('NatureExperimentLogs', (q) => q.NatureExperimentID === x.ID && q.AttachmentID).map((q) => ({ q, a: s.get('Attachments', q.AttachmentID) })).filter((y) => /^data:image/.test(y.a?.FileURL ?? '')).sort((a, b) => a.q.LoggedAt - b.q.LoggedAt);
  const [every, setEvery] = useState(x.ShotEveryMinutes || 15); const [on, setOn] = useState(false); const [taken, setTaken] = useState(0); const [i, setI] = useState(-1); const [play, setPlay] = useState(false); const gone = useRef(false); useAwake(on); const n = l.length; const p = l[i < 0 ? n - 1 : Math.min(i, n - 1)];
  const rows = (a) => [a, { table: 'NatureExperimentLogs', set: { NatureExperimentID: x.ID, LoggedAt: clock.now(), AttachmentID: '@0' } }]; const file = (url) => ({ table: 'Attachments', set: { FileName: `${x.Name}.jpg`, Name: x.Name, MediaType: 'image/jpeg', DocumentType: 'Photo', FileURL: url, SizeBytes: Math.round(url.length * 0.75), CapturedFrom: 'Made in Seymour', ...about('NatureExperiments', x.Key, 'J06') } });
  const shoot = async () => { let st = null; let had = false; try { st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } }); had = true; if (gone.current) return; const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = st; await v.play(); await new Promise((ok) => { setTimeout(ok, 900); }); if (gone.current) return; const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)); const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); saveFrom(app.store, { name: 'Keep a photo' }, rows(file(c.toDataURL('image/jpeg', 0.75)))); setTaken((t) => t + 1); app.redraw(); } catch (e) { console.error(e); toast(had ? 'That photo could not be kept. Try again.' : whyNot(e)); setOn(false); } finally { for (const t of st?.getTracks() ?? []) t.stop(); } };
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  useEffect(() => { if (!on) return undefined; setTaken(0); shoot(); const t = setInterval(shoot, Math.max(1, Number(every) || 15) * 6e4); return () => clearInterval(t); }, [on]);
  useEffect(() => { if (on && taken >= MOST) setOn(false); }, [taken]);
  useEffect(() => { if (!play) return undefined; let k = 0; setI(0); const t = setInterval(() => { k += 1; if (k >= n) { setPlay(false); return; } setI(k); }, 350); return () => clearInterval(t); }, [play]);
  return html`<div style=${pad}>${p ? html`<img src=${p.a.FileURL} alt=${`${x.Name}, ${photoLabel(p.q.LoggedAt, clockText(p.q.LoggedAt))}`} style="width:min(100%,26rem);border-radius:14px;display:block" /><p style="margin:.2rem 0;color:var(--muted)">${photoLabel(p.q.LoggedAt, clockText(p.q.LoggedAt))}. Photo ${l.indexOf(p) + 1} of ${n}.</p>` : html`<p style="margin:.3rem 0;color:var(--muted)">No photos yet. Stand the device so it sees the whole dish.</p>`}
    <div style=${row}>${n > 1 && html`<button type="button" disabled=${play} onClick=${() => setPlay(true)}>Play them in order</button>`}<${AddPhoto} name=${x.Name} label="Add a photo" about=${about('NatureExperiments', x.Key, 'J06')} rows=${() => rows(null).slice(1)} />${mayUse('camera') && (on ? html`<button type="button" onClick=${() => setOn(false)}>Stop taking photos</button>` : html`<button type="button" onClick=${() => setOn(true)}>Take one every ${every} minutes</button>`)}</div>
    ${mayUse('camera') && !on && html`<label class="fld"><span>Minutes between photos</span><input type="number" min="1" max="240" value=${every} onInput=${(e) => setEvery(e.target.value)} /></label>`}${on && html`<p role="status" style="margin:.3rem 0">${taken} taken. The camera turns on for each photo, then off. Keep this page open and the device plugged in. It stops after ${MOST}.</p>`}</div>`;
}

/** Photo after photo of a room: each one becomes a thing in the pile, to be named sitting down. */
function RoomPhotos({ s, room }) {
  const [busy, setBusy] = useState(null); const pile = s.where('Belongings', (b) => b.RoomID === room.ID && b.NeedsDetails); const pics = pile.flatMap((b) => photosOf(s, 'Belongings', b.Key).slice(-1).map((p) => ({ b, p }))).slice(-12);
  const add = async (files) => { const l = [...files].slice(0, 40); let n = 0; const had = pile.length; for (const f of l) { setBusy(`Keeping photo ${n + 1} of ${l.length}...`); try { const url = await shrink(f, 1000); saveFrom(app.store, { name: 'Room photos' }, [{ table: 'Belongings', set: { Name: `${room.Name}, photo ${had + n + 1}`, RoomID: room.ID, HomeID: room.HomeID, Quantity: 1, NeedsDetails: 1 } }, { table: 'Attachments', set: { FileName: `${room.Name}.jpg`, Name: room.Name, MediaType: 'image/jpeg', DocumentType: 'Photo', FileURL: url, SizeBytes: Math.round(url.length * 0.75), CapturedFrom: 'Upload', ...about('Belongings', '@0.Key', 'G03') } }, ...(n ? [] : [{ table: 'Rooms', id: room.ID, set: { LastPhotoDate: today() } }])]); n += 1; } catch (e) { toast(e.message); } } setBusy(null); if (n) toast(`${n === 1 ? '1 photo is' : `${n} photos are`} in the pile. Open Name the pile when you sit down.`); app.redraw(); };
  return html`<div style=${pad}><div style=${row}><label class="btn"><${Icon} name="camera" size=${17} />${busy ?? 'Add photos of things'}<input type="file" accept="image/*" multiple disabled=${!!busy} class="fhide" onChange=${(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; add(l); }} /></label>${mayUse('camera') && !busy && html`<${Camera} label="Take one now" hint="One thing in each photo. Press again for the next." onShot=${(b) => add([b])} />`}</div><p style="margin:.2rem 0;color:var(--muted)">Each photo joins the pile as its own thing. You can pick up to 40 at once.</p>${pics.length > 0 && html`<div style=${row}>${pics.map((x) => html`<img src=${x.p.a.FileURL} alt=${x.b.Name} style="height:5.5rem;border-radius:10px" />`)}</div>`}</div>`;
}

/** Reads the printed words in photos and PDFs already kept, so a search finds them. Photos of people and places usually have none, and are not asked about again on this visit. */
const looked = new Set(); const READABLE = /^data:(?:image\/|application\/pdf)/; const blobOf = (u) => new Blob([Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), (c) => c.charCodeAt(0))], { type: /^data:([^;,]+)/.exec(u)?.[1] ?? 'image/jpeg' });
function ReadKept({ s }) {
  const [busy, setBusy] = useState(null); const gone = useRef(false); useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []); const l = s.where('Attachments', (a) => READABLE.test(a.FileURL ?? '') && !String(a.FullText ?? '').trim() && !looked.has(a.ID)); if (!l.length && !busy) return html`<p style=${`${pad};color:var(--muted)`}>Every photo and PDF kept here has been read.</p>`;
  const go = async () => { let n = 0; const all = l.slice(0, 25); for (const [i, a] of all.entries()) { if (gone.current) break; setBusy(`Reading ${i + 1} of ${all.length}...`); try { const t = await wordsIn([blobOf(a.FileURL)]); looked.add(a.ID); if (t.replace(/[^\p{L}\p{N}]/gu, '').length > 11) { saveFrom(app.store, { name: 'Read the words in a photo' }, [{ table: 'Attachments', id: a.ID, set: { FullText: maskNumbers(t) } }]); n += 1; } } catch (e) { if (/could not be loaded/.test(e.message)) { toast(e.message); break; } looked.add(a.ID); } } if (!gone.current) { setBusy(null); app.redraw(); } if (n) toast(`${n === 1 ? '1 file' : `${n} files`} can now be found by the words inside.`); else toast('No printed words were found in those.'); };
  return html`<div style=${pad}><div style=${row}><button type="button" disabled=${!!busy} onClick=${go}><${Icon} name="scan-text" size=${17} />${busy ?? 'Read them'}</button><span style="color:var(--muted)">${l.length === 1 ? '1 photo or PDF has' : `${l.length} photos and PDFs have`} not been read for words. It happens on this device.</span></div></div>`;
}

const WITH = {
  'K06/find': (r, v, s) => (s.where('Attachments', (a) => READABLE.test(a.FileURL ?? '')).length ? { pictureName: 'Words inside your photos and PDFs', picture: html`<${ReadKept} s=${s} />` } : null),
  'G03/capture': (r, v, s) => { const x = s.get('Rooms', v.room); return x && { pictureName: 'Or just take photos', picture: html`<${RoomPhotos} key=${x.ID} s=${s} room=${x} />` }; },
  'J06/lab': (r, v, s) => { const x = s.get('NatureExperiments', v.exp); return x && { pictureName: 'Photos of it', picture: html`<${LapsePhotos} key=${x.ID} s=${s} x=${x} />` }; },
  'G03/where': () => labelScan, 'G04/boxes': () => labelScan,
  'G04/tour': (r, v, s) => { const l = s.get('PropertyListings', v.place); return l && album(s, 'G04', 'PropertyListings', l, v.room || v.saw || 'Tour photo', 'Add a photo of this place'); },
  'G05/lost': (r, v, s) => { const p = s.get('Pets', v.pet); if (!p || !r.text) return null; const pic = photosOf(s, 'Pets', p.Key).at(-1) ?? real([s.get('Attachments', p.PhotoAttachmentID)].filter(Boolean).map(seen))[0]; return { pictureName: 'The flyer, ready to print or post', picture: html`<div><${Flyer} text=${r.text} photo=${pic?.a.FileURL ?? null} name=${`Lost, ${p.Name}.png`} add=${html`<${AddPhoto} name=${p.Name} label=${pic ? 'Use another photo' : 'Add the photo'} about=${about('Pets', p.Key, 'G05')} />`} /><${Seen} key=${p.ID} s=${s} pet=${p} /></div>` }; },
  'G05/birthday': (r, v, s) => { const p = s.get('Pets', v.pet); return p && { pictureName: 'Then and now', picture: html`<${Compare} key=${p.ID} photos=${photosOf(s, 'Pets', p.Key)} none="Add a photo each year, taken the same way. Then slide from one to the other." add=${html`<${AddPhoto} name=${p.Name} label="Add this year's photo" ghost=${photosOf(s, 'Pets', p.Key).at(-1)?.a.FileURL ?? null} about=${about('Pets', p.Key, 'G05')} />`} />` }; },
  'G06/crash': (r, v, s) => { const c = s.get('Vehicles', v.car); return c && album(s, 'G06', 'Vehicles', c, 'After the crash', 'Add a photo from the scene'); },
  'G06/diy': (r, v, s) => { const l = s.get('MaintenanceLogs', v.job); return l && album(s, 'G06', 'MaintenanceLogs', l, l.Description, 'Add a photo of a step'); },
  'D06/packet': (r, v, s) => {
    const c = s.get('InsuranceClaims', v.claim); if (!c || !r.text) return null; const inc = s.get('Incidents', c.IncidentID); const items = s.where('DamageItems', (d) => d.InsuranceClaimID === c.ID || (inc && d.IncidentID === inc.ID)); const keys = new Set([c.Key, inc?.Key, ...items.map((i) => i.Key)].filter(Boolean)); const ids = new Set(items.flatMap((i) => [i.BeforeAttachmentID, i.AfterAttachmentID]).filter(Boolean));
    return { pictureName: 'One PDF to send', picture: html`<div><${JoinFiles} cover=${r.text} name=${`Claim packet, ${c.Description ?? 'claim'}`} kept=${filesOf(s.where('Attachments', (a) => keys.has(a.EntityKey) || ids.has(a.ID)))} /><div style=${`${row};${pad}`}><${AddPhoto} name="Photo of the damage" label="Keep a photo with this claim" about=${about('InsuranceClaims', c.Key, 'D06')} /></div></div>` };
  },
  'D06/storm': (r, v, s) => { const h = s.get('Homes', v.home); const w = h && s.where('PropertyInspections', (i) => i.InspectionType === 'Photo proof' && i.HomeID === h.ID && (!i.FinishedAt || i.InspectionDate === today())).sort((a, b) => (a.CreatedAt ?? 0) - (b.CreatedAt ?? 0)).at(-1); return w ? { pictureName: 'Your photo walk', picture: html`<${Walk} key=${w.ID} s=${s} walk=${w} />` } : null; },
  'D09/packet': (r, v, s) => { if (!r.text) return null; const y = Number(v.year) || Number(today().slice(0, 4)) - 1; const near = (a) => { const o = ['TaxDocuments', 'TaxReturns', 'TaxItems'].includes(a.EntityType) ? s.byKey(a.EntityType, a.EntityKey) : null; return o ? Number(o.TaxYear) === y : a.DocumentType === 'Tax form' && String(a.DocumentDate ?? '').startsWith(String(y)); }; return { pictureName: 'One PDF to send', picture: html`<${JoinFiles} cover=${r.text} name=${`Tax packet ${y}`} kept=${filesOf(s.where('Attachments', near))} />` }; },
};
/** The module's tools, each with its photo or file part. A tool that already shows a picture keeps it. */
export const withFiles = (code, tools) => tools.map((t) => { const more = WITH[`${code}/${t.key}`]; if (!more) return t; return { ...t, run(v, ctx) { const r = t.run(v, ctx) ?? {}; if (r.picture) return r; let add = null; try { add = more(r, v, ctx.store); } catch (e) { console.error(e); } return add ? { ...r, ...add } : r; } }; });
export const FILE_TOOLS = Object.keys(WITH);
