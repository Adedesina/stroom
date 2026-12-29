// The site under the plan: roads, sidewalks, pavement edges, parcels, neighbouring buildings and the lot line.
// Monochrome greys; the lot line is the property-line dash-dot. Heights that were assumed (not measured or counted)
// get a dashed outline so a guess never looks like a fact.
import { fmtIn } from './units.js';
import { lotSides } from './site.js';
import { ringArea } from './walls.js';
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif', MONO = 'ui-monospace, "SF Mono", Menlo, monospace';
let FACE = MONO; export const plainText = () => { FACE = SANS; };      // the Studio writes the site in the same face as everything else

export function drawSite(g, G, X, Y, S, ui) {
  if (!G) return;
  const path = (P, close) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); if (close) g.closePath(); };
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  // real mapped areas (a county's pavement, sidewalks, driveways, parking), where they exist
  const SURF = { road: '#dedcd6', parking: '#e2e0db', drive: '#e2e0db', sidewalk: '#eae8e3' };
  for (const k of ['road', 'parking', 'drive', 'sidewalk']) {
    g.fillStyle = SURF[k];
    for (const f of G.surfaces) if (f.kind === k) { path(f.P, true); g.fill(); }
  }
  // roads and walks at estimated widths, only where no real areas were mapped
  g.strokeStyle = '#dedcd6';
  for (const r of G.roads) if (r.ribbon !== false) { g.lineWidth = Math.max(1, r.w * S); path(r.P); g.stroke(); }
  g.strokeStyle = '#e9e7e2';
  for (const r of G.walks) if (r.ribbon !== false) { g.lineWidth = Math.max(1, r.w * S); path(r.P); g.stroke(); }
  g.strokeStyle = 'rgba(17,18,17,0.10)'; g.lineWidth = 1; g.setLineDash([2, 3]);
  for (const r of G.walks) { if (r.ribbon !== false && (r.kind === 'sidewalk' || r.kind === 'crossing')) { path(r.P); g.stroke(); } }
  g.setLineDash([]);
  // county pavement edges: where the pavement really ends
  g.strokeStyle = '#a7a59e'; g.lineWidth = 1;
  for (const e of G.edges) { path(e.P); g.stroke(); }
  // parcels
  g.strokeStyle = '#c6c4be'; g.lineWidth = 0.8;
  for (const p of G.parcels) { path(p.P, true); g.stroke(); }
  // buildings
  for (const b of G.buildings) {
    path(b.P, true);
    if (b.onLot || b.way) {      // standing on the lot today: shown as existing (to be replaced), never as a neighbour
      g.strokeStyle = '#8f8d86'; g.lineWidth = 0.8; g.setLineDash([5, 3]); g.stroke(); g.setLineDash([]);
      continue;
    }
    g.fillStyle = b.id === ui.siteHover ? '#bcbab3' : '#cfcdc6'; g.fill();
    g.strokeStyle = '#8f8d86'; g.lineWidth = 0.8;
    if (b.height.basis === 'assumed') g.setLineDash([3, 2]);
    g.stroke(); g.setLineDash([]);
  }
  // building heights, when there is room to read them
  if (S > 1.2) {
    g.font = `9px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#56574f';
    for (const b of G.buildings) {
      const c = b.P.reduce((a, p) => [a[0] + p[0] / b.P.length, a[1] + p[1] / b.P.length], [0, 0]);
      if (Math.abs(b.P.reduce((s, p, i) => { const q = b.P[(i + 1) % b.P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2) * S * S > 2600) g.fillText(b.onLot || b.way ? 'EXISTING' : `${b.height_m.toFixed(1)} m${b.height.basis === 'measured' ? '' : '*'}`, X(c[0]), Y(c[1]));
    }
  }
  // street names along the road
  if (S > 0.5) {
    g.font = `11.5px ${FACE}`; g.fillStyle = '#44453f'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const seen = new Set();
    for (const r of [...G.roads].sort((a, b) => b.w - a.w)) {
      if (!r.name || seen.has(r.name) || r.P.length < 2) continue;
      let best = null;
      for (let i = 0; i < r.P.length - 1; i++) { const a = r.P[i], b = r.P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!best || L > best.L) best = { a, b, L }; }
      if (best.L * S < r.name.length * 7) continue;
      seen.add(r.name);
      let ang = Math.atan2(best.b[1] - best.a[1], best.b[0] - best.a[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
      g.save(); g.translate(X((best.a[0] + best.b[0]) / 2), Y((best.a[1] + best.b[1]) / 2)); g.rotate(ang); g.fillText(r.name.toUpperCase(), 0, 0); g.restore();
    }
  }
  // the lot
  if (G.lot) {
    // your lot: the one ground that is yours to draw on. White, in a strong line; everything else on the map is grey and thin
    path(G.lot.P, true); g.fillStyle = ui.print ? 'rgba(17,18,17,0.035)' : 'rgba(255,255,255,0.72)'; g.fill();
    g.strokeStyle = '#111211'; g.lineWidth = ui.lotOn ? 3 : 2; g.setLineDash([12, 3, 2, 3]); g.stroke(); g.setLineDash([]);
  }
  // the setbacks: the line a building keeps behind, how far it lies from each side, and the area it leaves
  if (G.build && (G.build.rings || ui.setback)) {
    const B = G.build, hot = ui.setback && B.sides[ui.setback.hot]; g.strokeStyle = '#111211';
    if (hot) { path(hot.P); g.lineWidth = 5; g.stroke(); if (!hot.d && ui.setback.inches > 0 && !ui.setback.pulling) { g.globalAlpha = 0.45; g.lineWidth = 1.5; g.setLineDash([5, 4]); for (const e of hot.edges) { const k = ui.setback.inches / 6; path([[e.a[0] + e.n[0] * k, e.a[1] + e.n[1] * k], [e.b[0] + e.n[0] * k, e.b[1] + e.n[1] * k]]); g.stroke(); } g.globalAlpha = 1; } }
    g.lineWidth = 1.2; g.setLineDash([5, 4]); for (const r of B.rings || []) { path(r, true); g.stroke(); } g.setLineDash([]);
    g.font = `11px ${FACE}`; g.fillStyle = '#111211'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const m of B.marks) {
      const a = [X(m.a[0]), Y(m.a[1])], b = [X(m.b[0]), Y(m.b[1])], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) continue; const t = fmtIn(m.inches), across = Math.abs(b[0] - a[0]) > L * 0.7, w = g.measureText(t).width;
      g.lineWidth = 0.8; g.beginPath(); g.moveTo(...a); g.lineTo(...b); for (const q of [a, b]) { g.moveTo(q[0] - 3, q[1] + 3); g.lineTo(q[0] + 3, q[1] - 3); } g.stroke();
      if (across ? L < w : L < 15) continue; if (across) g.fillText(t, (a[0] + b[0]) / 2, a[1] - 9); else g.fillText(t, a[0] + w / 2 + 7, (a[1] + b[1]) / 2);
    }
    const all = ui.print ? [] : (B.rings || []).flat(); if (all.length) {      // a note for whoever draws: on paper it would run into the scale
      const x = Math.min(...all.map((p) => X(p[0]))), y = Math.max(...all.map((p) => Y(p[1]))); g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(`${Math.round(B.sf).toLocaleString('en-US')} SF INSIDE`, x + 25, y - 25); }
  }
  if (ui.sitePick) {
    for (const p of G.parcels) if (p.id === ui.siteHover) { path(p.P, true); g.fillStyle = 'rgba(17,18,17,0.08)'; g.fill(); g.strokeStyle = '#111211'; g.lineWidth = 1.2; g.stroke(); }
  }
  g.restore();
}

export function drawAttribution(g, data, [x, y, room = 1e9]) {
  if (!data) return;
  const names = Object.entries(data.sources).map(([k, s]) => (k === 'osm' ? '© OpenStreetMap contributors' : s.name.split(',')[0])).filter((v, i, a) => a.indexOf(v) === i);
  g.save(); g.font = `10.5px ${FACE}`; g.fillStyle = '#55564f'; g.textAlign = 'right'; g.textBaseline = 'bottom';
  g.textBaseline = 'top'; const L = ['']; for (const n of names) { const t = L[L.length - 1], u = t ? `${t} · ${n}` : n; if (t && g.measureText(u).width > room) L.push(n); else L[L.length - 1] = u; }
  L.forEach((t, i) => g.fillText(t, x, y - (L.length - 1 - i) * 12)); g.restore();      // as many lines as the room beside the tool bar needs
}

// Your other lots, over all that is drawn: they and what stands on them are faint, so that the lot you work on stands out. A click makes one yours to work on.
export function drawOthers(g, G, X, Y, ui) {
  const path = (R) => { g.beginPath(); R.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.closePath(); };
  g.save();
  for (const L of G.others) {
    const hot = ui.lotHover === L.id && !ui.print; path(L.P); g.fillStyle = ui.print ? 'rgba(255,255,255,0.7)' : hot ? 'rgba(250,250,248,0.62)' : 'rgba(236,235,232,0.66)'; g.fill();
    g.strokeStyle = hot ? '#111211' : '#a5a39c'; g.lineWidth = hot ? 1.6 : 1; g.stroke();
    g.strokeStyle = '#b9b7b0'; g.setLineDash([5, 4]); for (const r of L.build.rings || []) { path(r); g.stroke(); } g.setLineDash([]);
    const c = [0, 1].map((k) => (Math.min(...L.P.map((p) => p[k])) + Math.max(...L.P.map((p) => p[k]))) / 2), wide = X(Math.max(...L.P.map((p) => p[0]))) - X(Math.min(...L.P.map((p) => p[0]))), t = (L.address || `LOT ${L.id}`).split(',')[0].toUpperCase();
    g.font = `11px ${FACE}`; g.fillStyle = hot ? '#111211' : '#55564f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(g.measureText(t).width < wide - 12 ? t : t.split(' ')[0], X(c[0]), Y(c[1]));
  }
  g.restore();
}

// How long each side of your lot is, outside it, and the size of what the setbacks leave, inside that. To the nearest inch: the county's lines are no better
export function drawSizes(g, G, X, Y, bare = false, inner = true, paper = false) {
  const rows = [], add = (P, out, once) => { const seen = [], z = ringArea(P) > 0 ? 1 : -1; for (const is of lotSides(P)) { const a = P[is[0]], b = P[(is.at(-1) + 1) % P.length], L = Math.round(is.reduce((s, i) => { const q = P[(i + 1) % P.length]; return s + Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); }, 0) * 6); if (once && seen.includes(L)) continue; seen.push(L); rows.push({ a: [X(a[0]), Y(a[1])], b: [X(b[0]), Y(b[1])], t: fmtIn(L), k: z * (out ? 1 : -1) }); } };
  add(G.lot.P, true, false); if (inner) for (const r of G.build.rings || []) add(r, false, true);
  g.save(); g.font = `500 13px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#55564f'; g.lineWidth = 0.8;
  const top = G.lot.P.reduce((q, p) => (p[0] + p[1] < q[0] + q[1] ? p : q)); g.save(); g.textAlign = 'left'; g.fillStyle = '#111211'; g.fillText(`${G.parcels.length > 1 || G.others.length ? 'YOUR LOT · ' : ''}${(G.lot.address || `LOT ${G.lot.id}`).split(',')[0].toUpperCase()} · ${Math.round(G.lot.area_m2 * 10.7639).toLocaleString('en-US')} SF`, paper ? Math.max(40, X(top[0])) : X(top[0]), Y(top[1]) - 32); g.restore();      // over its upper left corner
  if (!bare) for (const { a, b, t, k } of rows) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), w = g.measureText(t).width; if (L < w + 26) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], off = 17 + Math.max(0, Math.abs(u[1]) * w / 2 - 10), n = [u[1] * k * off, -u[0] * k * off], p = [a[0] + n[0], a[1] + n[1]], q = [b[0] + n[0], b[1] + n[1]], at = 0.32, m = [p[0] + (q[0] - p[0]) * (u[0] + u[1] > 0 ? at : 1 - at), p[1] + (q[1] - p[1]) * (u[0] + u[1] > 0 ? at : 1 - at)], half = (Math.abs(u[0]) * w + Math.abs(u[1]) * 12) / 2 + 5;
    g.beginPath(); g.moveTo(...p); g.lineTo(m[0] - u[0] * half, m[1] - u[1] * half); g.moveTo(m[0] + u[0] * half, m[1] + u[1] * half); g.lineTo(...q); for (const e of [p, q]) { g.moveTo(e[0] - 3, e[1] + 3); g.lineTo(e[0] + 3, e[1] - 3); } g.stroke(); g.fillStyle = '#111211'; g.fillText(t, ...m);
  }
  g.restore();
}
// a length to judge by, whatever the zoom: it ends at x, y
export function drawScale(g, S, x, y) {
  const ft = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((f) => f * 2 * S >= 56) || 1000, w = ft * 2 * S; g.save(); g.strokeStyle = '#55564f'; g.fillStyle = '#111211'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - w, y - 4); g.lineTo(x - w, y); g.lineTo(x, y); g.lineTo(x, y - 4); g.moveTo(x - w / 2, y - 3); g.lineTo(x - w / 2, y); g.stroke(); g.font = `500 13px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText(`${ft} ft`, x - w / 2, y - 6); g.restore();
}
