// Shared by every framework's test app.
export const policy = trustedTypes.createPolicy('seymour-item', { createHTML: (s) => s });
export const rows = Array.from({ length: 2000 }, (_, i) => ({ id: i, title: `Item ${i} about something`, read: i % 3 === 0, color: `hsl(${i % 360} 60% 40%)` }));
export const BODY = '<p>An <b>item</b> body with a <a href="https://example.com">link</a>.</p>';
export function report(name, t0) {
  window.__mounted = performance.now() - t0;
  window.__name = name;
}
