// A small line chart: one line, one scale, and a read-out of the point under the finger, the pointer or the arrow keys.

import { t as T } from '../../i18n.js';
import { el } from '../core/util.js';

// Two or three round numbers for the scale, so that the line has room above and below.
function scaleOf(values, floor) {
  const lo = Math.min(...values); const hi = Math.max(...values);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.08, 1);
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => span / s <= 3) || 1000;
  const from = floor === 0 ? 0 : Math.floor((lo - span * 0.1) / step) * step;
  const to = Math.max(from + step, Math.ceil((hi + span * 0.05) / step) * step);
  return { from, to, step: floor === 0 ? to / 2 : step * Math.max(1, Math.round((to - from) / step / 2)) };
}

// points: [{ label, value, note }], oldest first. floor: 0 when the scale has to start at nothing.
export function lineChart({ title, points, unit, floor = null, digits = 0 }) {
  const fmt = (v) => v.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: digits, useGrouping: false });
  const box = el('figure', 'chart');
  const read = el('div', 'chart-read'); const big = el('b'); const when = el('span', 'tiny'); read.append(big, when);
  box.append(el('figcaption', '', title), read);
  const plot = el('div', 'chart-plot'); plot.tabIndex = 0; plot.setAttribute('role', 'img');
  const { from, to, step } = scaleOf(points.map((p) => p.value), floor);
  const x = (i) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100); const y = (v) => 100 - ((v - from) / (to - from)) * 100;
  for (let v = from; v <= to + 1e-9; v += step) {
    const line = el('span', 'chart-grid'); line.style.top = `${y(v)}%`; line.append(el('i', '', fmt(v))); plot.append(line);
  }
  const area = el('div', 'chart-area');
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points.map((p, i) => `${x(i).toFixed(2)},${y(p.value).toFixed(2)}`).join(' ')}"/></svg>`;
  area.append(t.content.firstChild);
  const cross = el('span', 'chart-cross'); area.append(cross);
  const dots = points.map((p, i) => { const d = el('span', 'chart-dot'); d.style.left = `${x(i)}%`; d.style.top = `${y(p.value)}%`; area.append(d); return d; });
  if (points.length > 16) area.classList.add('dense');
  plot.append(area); box.append(plot);
  const ends = el('div', 'chart-ends'); ends.append(el('span', '', points[0].label), el('span', '', points.length > 1 ? points[points.length - 1].label : '')); box.append(ends);
  let at = -1;
  const show = (i) => {
    if (i === at || i < 0 || i >= points.length) return;
    if (at >= 0) dots[at].classList.remove('on');
    at = i; dots[i].classList.add('on'); cross.style.left = `${x(i)}%`;
    big.textContent = fmt(points[i].value); when.textContent = [unit, points[i].label, points[i].note].filter(Boolean).join(' \u00b7 ');
    plot.setAttribute('aria-label', `${title}. ${points[i].label}: ${fmt(points[i].value)} ${unit || ''}`);
  };
  const near = (e) => { const r = area.getBoundingClientRect(); show(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1))) * (points.length - 1))); };
  plot.addEventListener('pointermove', near); plot.addEventListener('pointerdown', near);
  plot.addEventListener('pointerleave', () => show(points.length - 1));
  plot.addEventListener('keydown', (e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); show(Math.min(points.length - 1, Math.max(0, at + by))); } });
  show(points.length - 1);
  // The same numbers as a table, for whoever would rather read them.
  const more = el('details', 'chart-table'); more.append(el('summary', '', T('As a table')));
  const table = el('table');
  for (const p of [...points].reverse()) { const tr = el('tr'); tr.append(el('td', '', p.label), el('td', '', fmt(p.value)), el('td', '', p.note || '')); table.append(tr); }
  more.append(table); box.append(more);
  return box;
}
