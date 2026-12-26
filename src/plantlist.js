// plantlist.js: the plant list of a drawing (2026-12-24): counted from what stands in it, never typed, so it cannot say anything else than the plan does.
//   plantRows(state) -> [{ n, common, name, fam, tree, h, w, gh, gw, apart, where, from }]   feet; groundRows(state) -> [{ name, is, sf, laid: [{ say, in, cuyd }], why }]; csvOf(state)
import { landOf, within } from './ground.js';
import { plantingOf } from './planting.js';
import { plantIn } from './plants.js';
import { place } from './catalog.js';
import { isGrown } from './trees.js';

const r1 = (x) => Math.round(x * 10) / 10, cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export function plantRows(state) {
  const land = landOf(state), P = plantingOf(state), by = new Map(), add = (plant, h, w, apart, where, name) => {
    const p = plantIn({ plant }), k = `${plant ? p.name : name}|${Math.round(h * 12)}|${Math.round(w * 12)}`; let q = by.get(k);
    if (!q) by.set(k, (q = { n: 0, common: cap(p?.common || name || ''), name: p?.name || '', fam: p?.fam || '', h: r1(h), w: r1(w), gh: p ? r1(p.h) : null, gw: p ? r1(p.w) : null, apart: new Set(), where: new Map(), from: !p || p.from === 'own' ? '' : `${p.from} ${p.of}`.trim() })); q.n++; if (apart) q.apart.add(r1(apart)); q.where.set(where, (q.where.get(where) || 0) + 1);
  };
  for (const [id, b] of P?.beds || []) { const name = land.by.get(id).name; for (const k of b.mix) for (const p of b.L) if (p.k === k.id) add(k.plant, k.h, k.w, (b.wide[k.id] || 0) / 2, name); }
  for (const f of Object.values(state.furn || {})) { if (!isGrown(f) || f.hide) continue; const p = place(f), at = [p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2], q = land?.pieces.find((g) => within(g.rings, at)); add(f.plant || '', f.tall ? f.tall / 12 : 0, Math.min(p.win, p.din) / 12, 0, q ? q.name : land ? 'by itself' : '', f.name || p.def.name); }
  return [...by.values()].map((q) => ({ ...q, apart: [...q.apart].sort((a, b) => a - b), where: [...q.where].map(([name, n]) => ({ name, n })) })).sort((a, b) => b.h - a.h || a.name.localeCompare(b.name));
}
export const groundRows = (state) => (landOf(state)?.pieces || []).map((q) => ({ name: q.name, is: q.is, sf: r1(q.sf), laid: q.layers.map((l) => ({ say: l.say, in: l.in, cuyd: r1(l.cuyd) })), why: q.sh.ground.why || '' }));
const esc = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !/^-?[\d.]+$/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function csvOf(state) {
  const L = [['Count', 'Common name', 'Botanical name', 'Family', 'Height drawn (ft)', 'Width drawn (ft)', 'Height grown (ft)', 'Width grown (ft)', 'Apart (ft)', 'Where', 'Sizes from'], ...plantRows(state).map((q) => [q.n, q.common, q.name, q.fam, q.h || '', q.w, q.gh ?? '', q.gw ?? '', q.apart.join(' / '), q.where.map((w) => (q.where.length > 1 ? `${w.name} ${w.n}` : w.name)).filter(Boolean).join(', '), q.name ? q.from || 'its own' : ''])];
  const G = groundRows(state); if (G.length) L.push([], ['Ground', 'Kind', 'Area (sq ft)', 'Layer', 'Depth (in)', 'Volume (cu yd)', 'Why'], ...G.flatMap((g) => (g.laid.length ? g.laid : [{ say: '', in: '', cuyd: '' }]).map((l, i) => [i ? '' : g.name, i ? '' : g.is, i ? '' : g.sf, l.say, l.in, l.cuyd, i ? '' : g.why]))); return `\ufeff${L.map((r) => r.map(esc).join(',')).join('\r\n')}\r\n`;
}
