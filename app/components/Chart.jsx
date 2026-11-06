// Your own chart on the Dashboard (0.9.4): a measure by a grouping, as bars, a line, a
// doughnut or a table; drawn with SVG and CSS, no library.

import { t, num, firstDayOfWeek } from '@core/catalog.js';
import { useQuery } from '@core/use-query.js';
import { monthLabel } from '@core/time.js';

export const MEASURES = ['items', 'unread', 'read', 'favorites'];
export const GROUPINGS = ['category', 'feed', 'type', 'author', 'month', 'weekday'];
export const STYLES = ['bars', 'line', 'doughnut', 'table'];
const HUES = [140, 210, 30, 290, 0, 60, 180, 330, 100, 240, 20, 270];

/** @param {{ definition: { measure: string, grouping: string, style: string }, from: number, categoryKey: string | null }} props */
export function Chart({ definition, from, categoryKey }) {
  const q = useQuery('dashboard.chart', { grouping: definition.grouping, measure: definition.measure, from, categoryKey });
  /** @type {{ label: string, value: number }[]} */ let raw = q.result.value ?? [];
  // Weekdays from the first day of the week, months and weekdays in the formats chosen (0.12.2).
  if (definition.grouping === 'weekday') { const first = firstDayOfWeek() % 7; raw = [...raw].sort((a, b) => ((Number(a.label) - first + 7) % 7) - ((Number(b.label) - first + 7) % 7)); }
  const rows = raw.map((r) => ({ ...r, label: definition.grouping === 'weekday' ? t(`dashboard.weekday.${r.label}`) : definition.grouping === 'month' ? monthLabel(String(r.label)) : definition.grouping === 'type' ? t(`type.${r.label}`) : r.label || t('items.uncategorized') }));
  if (!rows.length) return <p class="caption muted">{t('dashboard.widget.empty')}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((a, r) => a + r.value, 0);
  if (definition.style === 'table') {
    return <table class="sy-table chart__table"><tbody>{rows.map((r) => <tr key={r.label}><td class="body">{r.label}</td><td class="meta sy-num chart__num">{num(r.value)}</td></tr>)}</tbody></table>;
  }
  if (definition.style === 'line') {
    const w = 300, h = 100;
    const pts = rows.map((r, i) => [rows.length > 1 ? (i / (rows.length - 1)) * w : w / 2, h - (r.value / max) * (h - 6) - 3]);
    return (
      <figure class="chart__line">
        <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={rows.map((r) => `${r.label}: ${num(r.value)}`).join(', ')}>
          <polyline fill="none" stroke="var(--accent)" stroke-width="2" points={pts.map((p) => p.join(',')).join(' ')} />
          {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3" fill="var(--accent)"><title>{`${rows[i].label}: ${num(rows[i].value)}`}</title></circle>)}
        </svg>
        <figcaption class="caption muted chart__axis"><span>{rows[0].label}</span><span>{rows[rows.length - 1].label}</span></figcaption>
      </figure>
    );
  }
  if (definition.style === 'doughnut') {
    let acc = 0;
    const slices = rows.slice(0, 12).map((r, i) => { const start = acc; acc += r.value / total; return { ...r, start, end: acc, color: `hsl(${HUES[i % HUES.length]} 55% 50%)` }; });
    const grad = slices.map((s) => `${s.color} ${Math.round(s.start * 360)}deg ${Math.round(s.end * 360)}deg`).join(', ');
    return (
      <div class="chart__doughnut">
        <div class="chart__ring" role="img" aria-label={slices.map((s) => `${s.label}: ${num(s.value)}`).join(', ')} style={`background: conic-gradient(${grad})`}><span class="chart__hole"><span class="label sy-num">{num(total)}</span></span></div>
        <ul class="chart__legend caption">{slices.map((s) => <li key={s.label}><span class="sy-dot" style={`background:${s.color}`} />{s.label} <span class="muted sy-num">{num(s.value)}</span></li>)}</ul>
      </div>
    );
  }
  return (
    <ul class="bars">
      {rows.map((r) => <li key={r.label} class="bars__row"><span class="bars__label body">{r.label}</span><span class="bars__track"><span class="bars__fill" style={`width:${Math.round((r.value / max) * 100)}%`} /></span><span class="caption sy-num bars__value">{num(r.value)}</span></li>)}
    </ul>
  );
}
