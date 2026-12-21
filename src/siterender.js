// The site under the plan: roads, sidewalks, pavement edges, parcels, neighbouring buildings and the lot line.
// Monochrome greys; the lot line is the property-line dash-dot. Heights that were assumed (not measured or counted)
// get a dashed outline so a guess never looks like a fact.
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
    g.font = `10px ${FACE}`; g.fillStyle = '#6d6e68'; g.textAlign = 'center'; g.textBaseline = 'middle';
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
    path(G.lot.P, true); g.fillStyle = 'rgba(17,18,17,0.035)'; g.fill();
    g.strokeStyle = '#111211'; g.lineWidth = 1.4; g.setLineDash([12, 3, 2, 3]); g.stroke(); g.setLineDash([]);
    const top = G.lot.P.reduce((a, p) => (p[1] < a[1] ? p : a));
    g.font = `10px ${FACE}`; g.fillStyle = '#111211'; g.textAlign = 'left'; g.textBaseline = 'bottom';
    g.fillText(`LOT ${G.lot.id} · ${Math.round(G.lot.area_m2 * 10.7639).toLocaleString('en-US')} SF`, X(top[0]) + 4, Y(top[1]) - 4);
  }
  if (ui.sitePick) {
    for (const p of G.parcels) if (p.id === ui.siteHover) { path(p.P, true); g.fillStyle = 'rgba(17,18,17,0.08)'; g.fill(); g.strokeStyle = '#111211'; g.lineWidth = 1.2; g.stroke(); }
  }
  g.restore();
}

export function drawAttribution(g, data, [x, y, room = 1e9]) {
  if (!data) return;
  const names = Object.entries(data.sources).map(([k, s]) => (k === 'osm' ? '© OpenStreetMap contributors' : s.name.split(',')[0])).filter((v, i, a) => a.indexOf(v) === i);
  g.save(); g.font = `9px ${FACE}`; g.fillStyle = '#7d7e78'; g.textAlign = 'right'; g.textBaseline = 'bottom';
  g.textBaseline = 'top'; const L = ['']; for (const n of names) { const t = L[L.length - 1], u = t ? `${t} · ${n}` : n; if (t && g.measureText(u).width > room) L.push(n); else L[L.length - 1] = u; }
  L.forEach((t, i) => g.fillText(t, x, y - (L.length - 1 - i) * 12)); g.restore();      // as many lines as the room beside the tool bar needs
}
