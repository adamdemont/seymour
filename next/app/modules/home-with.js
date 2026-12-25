// The photo and file parts of the home and money tools: a barcode read from a photo, photos kept with a place, a pet, a crash or a job, and one PDF to send. Not a module.
import { html, app, Icon, saveFile, toast, useEffect, useRef, useState } from '../ui/base.js';
import { clock, today } from '../core/dates.js';
import { saveFrom } from '../core/query.js';
import { AddPhoto, BigPhotos, Compare, fill, photoLabel, real, row } from './health-live.js';
import { readBars } from './health-bars.js';
import { JoinFiles, heldFiles } from './join-files.js';

const pad = 'padding:.4rem .8rem;white-space:normal';
const dayOf = (a) => a.DocumentDate ?? a.TakenAt ?? a.CreatedAt;
const seen = (a) => ({ a, day: String(dayOf(a) ?? ''), label: photoLabel(dayOf(a), a.Name) });
const photosOf = (s, table, key) => (key ? real(s.where('Attachments', { EntityType: table, EntityKey: key }).map(seen)) : []);
const about = (table, key, code) => ({ EntityType: table, EntityKey: key, ModuleCode: code, IsSensitive: 0, DocumentDate: today() });
const filesOf = (l) => heldFiles(l.map((a) => ({ table: 'Attachments', id: a.ID })));
/** Photos kept with one row, biggest first, and the button that adds one. */
const album = (s, code, table, x, name, label) => ({ pictureName: label, picture: html`<${BigPhotos} key=${x.ID} photos=${photosOf(s, table, x.Key).reverse()} none="No photos here yet." add=${html`<${AddPhoto} name=${name} label=${label} about=${about(table, x.Key, code)} />`} />` });

/** Fills the barcode box from a photo. The photo is read and forgotten. */
const scanBox = html`<div style=${`${row};${pad}`}><label class="btn"><${Icon} name="scan-barcode" size=${17} />Read it from a photo<input type="file" accept="image/*" capture="environment" style="position:absolute;width:1px;height:1px;opacity:0" onChange=${async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const c = await readBars(f); if (c) fill('scan', 'code', c); else toast('No barcode could be read. Fill the picture with it, flat and in good light, or type the numbers.'); } catch (x) { toast(x.message); } }} /></label><small>The photo stays on this device and is not kept.</small></div>`;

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

const WITH = {
  'D08/scan': () => ({ pictureName: 'Read a barcode', picture: scanBox }),
  'G04/tour': (r, v, s) => { const l = s.get('PropertyListings', v.place); return l && album(s, 'G04', 'PropertyListings', l, v.room || v.saw || 'Tour photo', 'Add a photo of this place'); },
  'G05/lost': (r, v, s) => { const p = s.get('Pets', v.pet); if (!p || !r.text) return null; const pic = photosOf(s, 'Pets', p.Key).at(-1) ?? real([s.get('Attachments', p.PhotoAttachmentID)].filter(Boolean).map(seen))[0]; return { pictureName: 'The flyer, ready to print or post', picture: html`<${Flyer} text=${r.text} photo=${pic?.a.FileURL ?? null} name=${`Lost, ${p.Name}.png`} add=${html`<${AddPhoto} name=${p.Name} label=${pic ? 'Use another photo' : 'Add the photo'} about=${about('Pets', p.Key, 'G05')} />`} />` }; },
  'G05/birthday': (r, v, s) => { const p = s.get('Pets', v.pet); return p && { pictureName: 'Then and now', picture: html`<${Compare} key=${p.ID} photos=${photosOf(s, 'Pets', p.Key)} none="Add a photo each year, taken the same way. Then slide from one to the other." add=${html`<${AddPhoto} name=${p.Name} label="Add this year's photo" about=${about('Pets', p.Key, 'G05')} />`} />` }; },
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
