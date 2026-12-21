// lotmap.js: choose a lot on a map (v0.9, 2026-12-17).
//
// A full-window map: OpenStreetMap tiles (grey, through /api/tile), and over them the county's own parcels for the
// view (/api/parcels), each a lot you can pick. Vacant land is hatched: vacant by the county's land-use class, never
// "for sale" (public records do not say what is for sale). Zoomed out, the map shows where parcel data exists.
// Search lists every match (/api/geocode) so the person chooses; nothing is guessed.
//
//   openLotMap({ at: {lat, lon} | null, onPick: async (pick) => {}, onClose })
//   pick = { kind: 'parcel', src, id, address, lat, lon } | { kind: 'point', lat, lon }
//
// Web Mercator throughout (the projection of the tiles). Parcels are fetched in fixed cells of the map, so panning
// loads only what is new, and a dense city block never asks the county for more than one cell at a time.

const TILE = 256, MIN_Z = 3, MAX_Z = 19.5, LOTS_Z = 16, SHOW_Z = 15;
const CELL = [0.006, 0.008];                         // degrees (lat, lon) of one parcel fetch
const INK = '#111211';
const mx = (lon, z) => ((lon + 180) / 360) * TILE * 2 ** z;
const my = (lat, z) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * TILE * 2 ** z;
const lonOf = (x, z) => (x / (TILE * 2 ** z)) * 360 - 180;
const latOf = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / (TILE * 2 ** z)))) * 180) / Math.PI;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const ringArea = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
// a point surely inside a lot (the centroid can fall outside an L-shaped lot): the widest middle of a horizontal cut
function insidePoint(r) {
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], k = p[0] * q[1] - q[0] * p[1]; A += k; cx += (p[0] + q[0]) * k; cy += (p[1] + q[1]) * k; }
  const c = A ? [cx / (3 * A), cy / (3 * A)] : r[0];
  if (inRing(c, r)) return c;
  const xs = []; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > c[1]) !== (yj > c[1])) xs.push(xi + ((c[1] - yi) * (xj - xi)) / (yj - yi)); }
  xs.sort((a, b) => a - b); let best = null;
  for (let i = 0; i + 1 < xs.length; i += 2) if (!best || xs[i + 1] - xs[i] > best[1] - best[0]) best = [xs[i], xs[i + 1]];
  return best ? [(best[0] + best[1]) / 2, c[1]] : r[0];
}

let coverage = null;
async function loadCoverage() { if (!coverage) coverage = fetch('/api/parcels?coverage=1').then((r) => r.json()).then((d) => d.coverage).catch(() => []); return coverage; }

export function openLotMap({ at = null, onPick, onClose } = {}) {
  const root = document.createElement('div');
  root.className = 'lotmap'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Choose a lot on the map');
  root.innerHTML = `
    <div class="lm-tiles"></div><canvas class="lm-over"></canvas>
    <div class="lm-top float glass">
      <b>Choose a lot</b>
      <div class="lm-q"><input id="lmQ" type="text" placeholder="Search a place or address" aria-label="Search a place or address" autocomplete="off"><button id="lmGo">Search</button></div>
      <ul id="lmList" class="lm-list" hidden></ul>
    </div>
    <div class="lm-tr float glass"><label class="lm-vac"><input id="lmVac" type="checkbox"> Vacant only</label><button id="lmClose" class="ic" aria-label="Close the map" title="Close (Esc)">×</button></div>
    <div class="lm-status float glass" id="lmStatus"></div>
    <div class="lm-card float glass" id="lmCard" hidden></div>
    <div class="lm-legend"><span><i class="lv"></i>vacant land (county class)</span><span><i class="ll"></i>lot line</span><span><i class="lc"></i>parcel data here</span></div>
    <div class="lm-attr" id="lmAttr">© OpenStreetMap contributors</div>`;
  document.body.appendChild(root);
  const $ = (id) => root.querySelector('#' + id);
  const tilesEl = root.querySelector('.lm-tiles'), cv = root.querySelector('.lm-over'), g = cv.getContext('2d');

  const S = {
    lat: at?.lat ?? 38.5, lon: at?.lon ?? -90.5, z: at ? 17.5 : 4.6,
    lots: new Map(), cells: new Map(), src: new Map(), hover: null, sel: null, point: null, vacOnly: false,
    pending: null, busy: 0, note: '', cov: [],
  };
  let W = 0, H = 0, dpr = 1, raf = 0;
  const hatch = (() => { const c = document.createElement('canvas'); c.width = c.height = 8; const h = c.getContext('2d'); h.strokeStyle = 'rgba(17,18,17,0.42)'; h.lineWidth = 1.1; h.beginPath(); h.moveTo(0, 8); h.lineTo(8, 0); h.moveTo(-2, 2); h.lineTo(2, -2); h.moveTo(6, 10); h.lineTo(10, 6); h.stroke(); return g.createPattern(c, 'repeat'); })();

  const toScr = (lon, lat) => [mx(lon, S.z) - mx(S.lon, S.z) + W / 2, my(lat, S.z) - my(S.lat, S.z) + H / 2];
  const toGeo = (x, y) => [lonOf(mx(S.lon, S.z) + x - W / 2, S.z), latOf(my(S.lat, S.z) + y - H / 2, S.z)];
  const view = () => { const [w, n] = toGeo(0, 0), [e, s] = toGeo(W, H); return { s, w, n, e }; };
  const covAt = (lat, lon) => S.cov.find((c) => lat >= c.box[0] && lat <= c.box[2] && lon >= c.box[1] && lon <= c.box[3]) || null;

  function resize() {
    dpr = window.devicePixelRatio || 1; W = root.clientWidth; H = root.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    draw();
  }
  function draw() { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }

  // ---- tiles: whole-zoom tiles (img elements, greyed by CSS), scaled to the fractional zoom ----
  function paintTiles() {
    const zi = Math.max(2, Math.min(19, Math.round(S.z))), sc = 2 ** (S.z - zi), n = 2 ** zi;
    const cx = mx(S.lon, zi), cy = my(S.lat, zi), x0 = Math.floor((cx - W / 2 / sc) / TILE), x1 = Math.floor((cx + W / 2 / sc) / TILE), y0 = Math.max(0, Math.floor((cy - H / 2 / sc) / TILE)), y1 = Math.min(n - 1, Math.floor((cy + H / 2 / sc) / TILE));
    const want = new Set();
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const xx = ((x % n) + n) % n, k = `${zi}/${xx}/${y}/${x}`; want.add(k);
      let el = tilesEl.querySelector(`[data-k="${k}"]`);
      if (!el) { el = document.createElement('img'); el.dataset.k = k; el.alt = ''; el.draggable = false; el.src = `/api/tile?z=${zi}&x=${xx}&y=${y}`; tilesEl.appendChild(el); }
      const L = (x * TILE - cx) * sc + W / 2, T = (y * TILE - cy) * sc + H / 2, s = TILE * sc;
      el.style.transform = `translate(${L}px, ${T}px)`; el.style.width = el.style.height = Math.ceil(s + 0.5) + 'px';
    }
    for (const el of [...tilesEl.children]) if (!want.has(el.dataset.k)) el.remove();
  }

  // ---- parcels, fetched by cell ----
  function cellsInView() {
    const v = view(), out = [];
    for (let i = Math.floor(v.s / CELL[0]); i <= Math.floor(v.n / CELL[0]); i++) for (let j = Math.floor(v.w / CELL[1]); j <= Math.floor(v.e / CELL[1]); j++) out.push([i, j]);
    const ci = (v.s + v.n) / 2 / CELL[0], cj = (v.w + v.e) / 2 / CELL[1];
    return out.sort((a, b) => Math.hypot(a[0] + 0.5 - ci, a[1] + 0.5 - cj) - Math.hypot(b[0] + 0.5 - ci, b[1] + 0.5 - cj)).slice(0, 16);
  }
  let fetchT = 0;
  function want() {
    clearTimeout(fetchT);
    fetchT = setTimeout(async () => {
      if (S.z < LOTS_Z) return;
      const todo = cellsInView().filter(([i, j]) => !S.cells.has(`${i},${j}`) && covAt((i + 0.5) * CELL[0], (j + 0.5) * CELL[1]));
      for (const c of todo) S.cells.set(`${c[0]},${c[1]}`, 'loading');
      S.busy += todo.length; status();
      const run = async ([i, j]) => {
        const key = `${i},${j}`, b = [i * CELL[0], j * CELL[1], (i + 1) * CELL[0], (j + 1) * CELL[1]];
        try {
          const r = await fetch(`/api/parcels?bbox=${b.map((x) => x.toFixed(6)).join(',')}`), d = await r.json();
          if (!r.ok) throw new Error(d.error || r.status);
          if (d.source) S.src.set(d.source.key, d.source);
          for (const p of d.parcels || []) if (!S.lots.has(p.id)) { const area = Math.abs(ringArea(p.ring)); S.lots.set(p.id, { ...p, src: d.source?.key, area, box: bbox(p.ring) }); }
          S.cells.set(key, 'done');
        } catch (e) { S.cells.delete(key); S.note = `Some lots did not load: ${e.message}`; }
        S.busy--; status(); draw(); if (!S.busy) resolvePending();
      };
      const q = [...todo]; await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) await run(q.shift()); }));
    }, 220);
  }
  const bbox = (r) => { let a = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of r) a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; return a; };
  function lotAt(lon, lat) {
    let best = null;
    for (const p of S.lots.values()) { const b = p.box; if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue; if (inRing([lon, lat], p.ring) && (!best || p.area < best.area)) best = p; }
    return best;
  }
  // a searched address: the lot under the point, else the lot whose own address matches (the Census point sits on the
  // street, not on the lot), else the nearest lot within 30 m
  function resolvePending() {
    if (!S.pending) return;
    const { lon, lat, label } = S.pending;
    let p = lotAt(lon, lat);
    if (!p && label) {
      const m = /^(\d+)\s+(.+?),/.exec(label), num = m?.[1], words = (m?.[2] || '').toUpperCase().split(/\s+/).filter((w) => w.length > 2 && !['STREET', 'AVENUE', 'ROAD', 'DRIVE'].includes(w));
      if (num) p = [...S.lots.values()].find((x) => x.address && new RegExp(`^${num}\\b`).test(x.address.toUpperCase()) && words.every((w) => x.address.toUpperCase().includes(w))) || null;
    }
    if (!p) {
      const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110540; let bd = 30;
      for (const x of S.lots.values()) { const c = insidePoint(x.ring), d = Math.hypot((c[0] - lon) * kx, (c[1] - lat) * ky); if (d < bd) { bd = d; p = x; } }
    }
    if (p) { S.pending = null; select(p); }
  }

  // ---- paint ----
  function paint() {
    paintTiles();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    // where parcel data exists (always; faint once zoomed in)
    for (const c of S.cov) {
      const [x0, y0] = toScr(c.box[1], c.box[2]), [x1, y1] = toScr(c.box[3], c.box[0]);
      if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) continue;
      g.save(); g.setLineDash([6, 4]); g.strokeStyle = S.z < SHOW_Z ? 'rgba(17,18,17,0.75)' : 'rgba(17,18,17,0.18)'; g.lineWidth = 1.2; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      if (S.z < SHOW_Z) { g.fillStyle = 'rgba(17,18,17,0.05)'; g.fillRect(x0, y0, x1 - x0, y1 - y0); }
      g.restore();
      if (S.z < 12) { const plain = document.body.classList.contains('studio-on'); g.font = plain ? '600 12px "Helvetica Neue", Helvetica, Arial, sans-serif' : '500 11px ui-monospace, SFMono-Regular, Menlo, monospace'; const t = plain ? c.name : c.name.toUpperCase(), w = g.measureText(t).width; const lx = Math.max(8, Math.min(W - w - 18, (x0 + x1) / 2 - w / 2)), ly = Math.max(20, y0 - 10); g.fillStyle = INK; if (plain) { g.beginPath(); g.roundRect(lx - 10, ly - 14, w + 20, 22, 11); g.fill(); } else g.fillRect(lx - 6, ly - 12, w + 12, 18); g.fillStyle = '#fff'; g.fillText(t, lx, ly + 1); c.hit = [lx - 6, ly - 12, w + 12, 18]; } else c.hit = null;
    }
    if (S.z >= SHOW_Z) {
      const lw = S.z >= 18 ? 1.3 : 0.9;
      for (const p of S.lots.values()) {
        const [a, b] = toScr(p.box[0], p.box[3]), [c2, d] = toScr(p.box[2], p.box[1]); if (c2 < 0 || d < 0 || a > W || b > H) continue;
        g.beginPath(); p.ring.forEach(([lon, lat], i) => { const [x, y] = toScr(lon, lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
        const dim = S.vacOnly && !p.vacant;
        if (p.vacant) { g.fillStyle = hatch; g.fill(); g.fillStyle = 'rgba(17,18,17,0.06)'; g.fill(); }
        if (S.hover === p.id && S.sel?.id !== p.id) { g.fillStyle = 'rgba(17,18,17,0.10)'; g.fill(); }
        g.strokeStyle = dim ? 'rgba(17,18,17,0.16)' : p.vacant ? 'rgba(17,18,17,0.95)' : 'rgba(17,18,17,0.6)'; g.lineWidth = p.vacant ? lw * 1.3 : lw; g.stroke();
      }
      if (S.sel?.ring) {
        g.beginPath(); S.sel.ring.forEach(([lon, lat], i) => { const [x, y] = toScr(lon, lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
        g.fillStyle = 'rgba(17,18,17,0.16)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
      }
    }
    if (S.point) { const [x, y] = toScr(S.point.lon, S.point.lat); g.fillStyle = INK; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    const srcs = [...S.src.values()].map((s) => s.parcels?.name).filter(Boolean);
    $('lmAttr').textContent = ['© OpenStreetMap contributors', ...new Set(srcs)].join(' · ');
  }

  function status() {
    const c = covAt(S.lat, S.lon); let t;
    if (S.z < LOTS_Z) t = c ? `Zoom in to see the lots of ${c.name}` : S.z < 9 ? `Parcels are available in ${S.cov.map((x) => x.name.replace(/ County/, '')).join(' · ')}. Click one, or search.` : 'No public parcel data here yet. Zoom in and click a point: you get the buildings and streets, without a lot line.';
    else if (!c) t = 'No public parcel data here yet. Click a point to use it: buildings and streets come from OpenStreetMap, without a lot line.';
    else {
      const v = view(); let n = 0, vac = 0;
      for (const p of S.lots.values()) { const b = p.box; if (b[2] < v.w || b[0] > v.e || b[3] < v.s || b[1] > v.n) continue; n++; if (p.vacant) vac++; }
      t = S.busy ? `Loading the lots of ${c.name}…` : `${n.toLocaleString('en-US')} lots in view · ${vac} vacant by county class. Click a lot.`;
    }
    $('lmStatus').textContent = S.note ? `${t} ${S.note}` : t;
  }

  // ---- the card for the chosen lot ----
  function select(p) {
    S.sel = p; S.point = null; draw();
    const src = S.src.get(p.src);
    $('lmCard').hidden = false;
    $('lmCard').innerHTML = `<b>${esc(p.address || 'Parcel ' + p.id)}</b>
      <ul class="lm-facts"><li><span>Parcel</span><b>${esc(p.id)}</b></li>${p.acres ? `<li><span>Area on record</span><b>${Number(p.acres).toFixed(3)} ac</b></li>` : ''}<li><span>Use</span><b>${esc(p.use || '—')}</b></li></ul>
      ${p.vacant ? `<p class="lm-vacant">Vacant land <small>${esc(src?.vacant_basis || 'county land-use class')}. Not a statement that it is for sale.</small></p>` : ''}
      <p class="mut">${esc(src?.name || '')} · county GIS outline, not a survey</p>
      <div class="lm-act"><button id="lmUse" class="pri">Use this lot</button><button id="lmCancel">Close</button></div>`;
    $('lmUse').onclick = () => { const [lon, lat] = insidePoint(p.ring); finish({ kind: 'parcel', src: p.src, id: p.id, address: p.address, lat, lon }); };
    $('lmCancel').onclick = clearSel;
  }
  function selectPoint(lon, lat) {
    S.sel = null; S.point = { lon, lat }; draw();
    $('lmCard').hidden = false;
    $('lmCard').innerHTML = `<b>A point, no lot line</b><p>${lat.toFixed(6)}, ${lon.toFixed(6)}</p><p class="mut">There is no public parcel data here yet, so there is no lot line. You get the buildings and streets around the point from OpenStreetMap.</p><div class="lm-act"><button id="lmUse" class="pri">Use this point</button><button id="lmCancel">Close</button></div>`;
    $('lmUse').onclick = () => finish({ kind: 'point', lat, lon });
    $('lmCancel').onclick = clearSel;
  }
  function clearSel() { S.sel = null; S.point = null; $('lmCard').hidden = true; draw(); }
  async function finish(pick) {
    const b = $('lmUse'); b.disabled = true; b.textContent = 'Loading the site…';
    try { await onPick?.(pick); close(); } catch (e) { b.disabled = false; b.textContent = pick.kind === 'parcel' ? 'Use this lot' : 'Use this point'; S.note = e.message; status(); }
  }

  // ---- moving the map ----
  function zoomAt(z, x = W / 2, y = H / 2) {
    z = Math.max(MIN_Z, Math.min(MAX_Z, z));
    const [lon, lat] = toGeo(x, y); S.z = z; const [lon2, lat2] = toGeo(x, y);
    S.lon += lon - lon2; S.lat += lat - lat2; S.lat = Math.max(-80, Math.min(80, S.lat));
    moved();
  }
  function flyTo(lat, lon, z) {
    // far away (more than two screens at either zoom): jump, so the map does not load every tile along the way
    const far = Math.max(Math.abs(mx(lon, S.z) - mx(S.lon, S.z)), Math.abs(my(lat, S.z) - my(S.lat, S.z))) > 2 * Math.max(W, H)
      && Math.max(Math.abs(mx(lon, z) - mx(S.lon, z)), Math.abs(my(lat, z) - my(S.lat, z))) > 2 * Math.max(W, H);
    if (far) { S.lat = lat; S.lon = lon; S.z = z; moved(); return; }
    const a = { lat: S.lat, lon: S.lon, z: S.z }, t0 = performance.now(), T = 650;
    const step = (t) => { const k = Math.min(1, (t - t0) / T), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; S.lat = a.lat + (lat - a.lat) * e; S.lon = a.lon + (lon - a.lon) * e; S.z = a.z + (z - a.z) * e; draw(); status(); if (k < 1) requestAnimationFrame(step); else moved(); };
    requestAnimationFrame(step);
  }
  function moved() { draw(); status(); want(); }

  const ptrs = new Map(); let drag = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), z0: S.z, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
    drag = { x: e.offsetX, y: e.offsetY, lat: S.lat, lon: S.lon, moved: false };
  });
  cv.addEventListener('pointermove', (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (drag?.pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; zoomAt(drag.z0 + Math.log2(Math.hypot(a[0] - b[0], a[1] - b[1]) / drag.pinch), drag.mid[0], drag.mid[1]); return; }
    if (drag && !drag.pinch) {
      const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
      if (Math.hypot(dx, dy) > 3) drag.moved = true;
      if (drag.moved) { S.lon = lonOf(mx(drag.lon, S.z) - dx, S.z); S.lat = Math.max(-80, Math.min(80, latOf(my(drag.lat, S.z) - dy, S.z))); draw(); status(); }
      return;
    }
    const [lon, lat] = toGeo(e.offsetX, e.offsetY), p = S.z >= SHOW_Z ? lotAt(lon, lat) : null;
    const hoverLabel = S.z < 12 && S.cov.some((c) => c.hit && e.offsetX >= c.hit[0] && e.offsetX <= c.hit[0] + c.hit[2] && e.offsetY >= c.hit[1] && e.offsetY <= c.hit[1] + c.hit[3]);
    cv.style.cursor = p || hoverLabel ? 'pointer' : S.z >= LOTS_Z ? 'crosshair' : 'grab';
    if ((p?.id || null) !== S.hover) { S.hover = p?.id || null; cv.title = p ? `${p.address || p.id}${p.vacant ? ' · vacant land' : ''}` : ''; draw(); }
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    if (!drag) return;
    const d = drag; drag = ptrs.size ? drag : null;
    if (d.pinch) { if (!ptrs.size) moved(); return; }
    if (d.moved) { moved(); return; }
    // a click
    const x = e.offsetX, y = e.offsetY;
    const label = S.z < 12 && S.cov.find((c) => c.hit && x >= c.hit[0] && x <= c.hit[0] + c.hit[2] && y >= c.hit[1] && y <= c.hit[1] + c.hit[3]);
    if (label) { flyTo((label.box[0] + label.box[2]) / 2, (label.box[1] + label.box[3]) / 2, 12.5); return; }
    const [lon, lat] = toGeo(x, y);
    if (S.z < LOTS_Z) { zoomAt(Math.min(LOTS_Z + 0.5, S.z + 2), x, y); return; }
    const p = lotAt(lon, lat);
    if (p) select(p);
    else if (!covAt(lat, lon)) selectPoint(lon, lat);
    else clearSel();
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); drag = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(S.z - e.deltaY * (e.ctrlKey ? 0.012 : 0.0025), e.offsetX, e.offsetY); }, { passive: false });
  cv.addEventListener('dblclick', (e) => zoomAt(S.z + 1, e.offsetX, e.offsetY));

  // ---- search: every match listed, the person picks ----
  let qT = 0, qN = 0;
  async function search(text, now = false) {
    clearTimeout(qT);
    const go = async () => {
      const t = text.trim(), n = ++qN, list = $('lmList');
      if (t.length < 3) { list.hidden = true; return; }
      list.hidden = false; list.innerHTML = '<li class="mut">Searching…</li>';
      try {
        const r = await fetch(`/api/geocode?q=${encodeURIComponent(t)}`), d = await r.json();
        if (n !== qN) return;
        if (!r.ok) throw new Error(d.error || r.status);
        const c = d.candidates || [];
        list.innerHTML = c.length ? c.map((x, i) => `<li><button data-i="${i}"><span>${esc(x.label)}</span><small>${x.parcels ? 'lots: ' + esc(x.parcels) : 'no parcel data here'}</small></button></li>`).join('') : '<li class="mut">No match. Try the street, city and state.</li>';
        list.querySelectorAll('button').forEach((b) => b.onclick = () => {
          const x = c[+b.dataset.i]; list.hidden = true; $('lmQ').value = x.label;
          const address = x.kind === 'address' || x.kind === 'coordinates';
          S.pending = x.parcels && address ? { lat: x.lat, lon: x.lon, label: x.label } : null;
          if (!x.parcels && address) selectPoint(x.lon, x.lat); else clearSel();
          flyTo(x.lat, x.lon, address ? 18.3 : x.parcels ? 16.5 : 15);

        });
      } catch (e) { if (n === qN) list.innerHTML = `<li class="mut">${esc(e.message)}</li>`; }
    };
    if (now) go(); else qT = setTimeout(go, 450);
  }
  $('lmQ').addEventListener('input', (e) => search(e.target.value));
  $('lmQ').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') search(e.target.value, true); if (e.key === 'Escape') close(); });
  $('lmGo').onclick = () => search($('lmQ').value, true);
  $('lmVac').onchange = (e) => { S.vacOnly = e.target.checked; draw(); };
  $('lmClose').onclick = () => close();
  const onKey = (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape') { e.stopPropagation(); if (S.sel || S.point) clearSel(); else close(); }
    if (e.key === '+' || e.key === '=') zoomAt(S.z + 1);
    if (e.key === '-') zoomAt(S.z - 1);
  };
  window.addEventListener('keydown', onKey, true);
  const ro = new ResizeObserver(resize); ro.observe(root);

  function close() { window.removeEventListener('keydown', onKey, true); ro.disconnect(); root.remove(); window.__lotmap = null; onClose?.(); }
  loadCoverage().then((c) => { S.cov = c || []; moved(); });
  resize(); moved(); setTimeout(() => $('lmQ').focus(), 50);
  const api = { S, close, flyTo, select, lotAt, toScr, toGeo, search, zoomAt, root };
  window.__lotmap = api;   // for the browser tests
  return api;
}
