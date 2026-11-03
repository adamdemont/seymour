// Export the current view (0.2.9): exactly the rows and columns on screen, as CSV or
// JSON, downloaded by the browser.

/** @param {{ key: string, label: string }[]} columns @param {any[]} rows */
export function toCsv(columns, rows) {
  const cell = (/** @type {unknown} */ v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [columns.map((c) => cell(c.label)).join(','), ...rows.map((r) => columns.map((c) => cell(r[c.key])).join(','))].join('\r\n') + '\r\n';
}

/** @param {{ key: string, label: string }[]} columns @param {any[]} rows */
export function toJson(columns, rows) {
  return JSON.stringify(rows.map((r) => Object.fromEntries(columns.map((c) => [c.key, r[c.key] ?? null]))), null, 2);
}

export function download(/** @type {string} */ name, /** @type {string} */ text, /** @type {string} */ type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
