// Quiet hours: "22:00" to "07:00" can run past midnight.
const min = (x) => { const m = /^(\d{1,2}):(\d\d)$/.exec(x ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
/** Is this moment inside the quiet hours? */
export function inQuiet(ms, from, until) { const a = min(from); const b = min(until); if (a === null || b === null || a === b) return false; const d = new Date(ms); const n = d.getHours() * 60 + d.getMinutes(); return a < b ? n >= a && n < b : n >= a || n < b; }
