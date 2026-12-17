import { TEST_SHELL, sampleOps, applyOp, cloneState, rid, wallRange, describeOp } from './model.js';
import { analyze } from './analyze.js';
import { CATALOG } from './catalog.js';
import { RULES } from './rules.js';
import { draw } from './render.js';
import { SEASONS, sunTimes, clock, compass } from './sun.js';
import { feasibleBand, wallWhy, slideRange, ghostForks } from './suggest.js';
import * as hist from './history.js';

const $ = (id) => document.getElementById(id);
const cv = $('plan');
let project = hist.load() || hist.newProject(TEST_SHELL, sampleOps());
let state, A, preview = null, forks = [], cancelForks = null, forksTimer = null, compareWith = '';
const ui = { sel: null, sun: { season: 0, minutes: 540 }, lens: { clear: true, walk: false, daylight: false, sight: true, access: false, sun: false }, band: null, draft: null, flash: null, deleting: false, cut: false, in3d: false };
const view = { scale: 12, ox: 40, oy: 40 };
const names = Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, v.name]));
let v3d = null;

// ---------- core loop ----------
function recompute({ keepForks = false } = {}) {
  state = hist.stateAt(project);
  A = analyze(state, aopts());
  if (ui.sel && !state.walls[ui.sel] && !state.furn[ui.sel] && !state.doors[ui.sel]) ui.sel = null;
  ui.band = ui.sel && state.walls[ui.sel] ? feasibleBand(state, ui.sel) : null;
  hist.save(project);
  if (!keepForks) scheduleForks();
  renderAll();
}

function aopts() { return { access: ui.lens.access, sun: ui.lens.sun ? ui.sun : null }; }
function current() { return preview || { s: state, A }; }
function renderAll() { paint(); renderTop(); renderPanel(); renderTimeline(); renderSunBar(); if (ui.in3d && v3d) v3d.show(current().s, current().A, ui.cut); }
function paint() { const c = current(); draw(cv, view, c.s, c.A, ui); }

function commit(op) {
  const forked = hist.commit(project, op);
  if (forked) toast(`You edited the past, so a new branch started: ${forked.name}`);
  preview = null;
  recompute();
}

function previewOp(op) {
  const s = cloneState(state); applyOp(s, op);
  preview = { s, A: analyze(s, aopts()) };
  paint(); renderTop();
}

function scheduleForks() {
  clearTimeout(forksTimer); if (cancelForks) cancelForks();
  forks = []; renderForks();
  if (project.head < hist.branch(project).ops.length) return;
  forksTimer = setTimeout(() => {
    const s = state, base = A;
    cancelForks = ghostForks(s, base, (res) => { forks = res; renderForks(); });
  }, 500);
}

// ---------- view ----------
function fit() {
  // fit into the open area between the floating panels (tray left, inspector right, bars top and bottom)
  const css = getComputedStyle(document.documentElement), L = parseFloat(css.getPropertyValue('--L')) + 28, R = parseFloat(css.getPropertyValue('--R')) + 28;
  const top = innerWidth > 1360 ? 76 : 130, bot = 76, pad = 24, W = state.shell.w + 20, H = state.shell.h + 8;
  const aw = cv.clientWidth - L - R - pad * 2, ah = cv.clientHeight - top - bot - pad * 2;
  view.scale = Math.max(4, Math.min(aw / W, ah / H));
  view.ox = L + pad + (aw - W * view.scale) / 2 + 2 * view.scale;
  view.oy = top + pad + (ah - H * view.scale) / 2 + 2 * view.scale;
}
const toCell = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - view.ox) / view.scale, y: (e.clientY - r.top - view.oy) / view.scale }; };

// ---------- hit tests ----------
function hitFurn(p) {
  for (let i = A.furn.length - 1; i >= 0; i--) { const f = A.furn[i], R = f.fp; if (p.x >= R.x && p.x <= R.x + R.w && p.y >= R.y && p.y <= R.y + R.h) return f; }
  return null;
}
function hitDoor(p) {
  const tol = Math.max(0.8, 8 / view.scale);
  return A.doors.find((d) => !d.entry && (d.v ? Math.abs(p.x - d.c) < tol && p.y > d.lo && p.y < d.hi : Math.abs(p.y - d.c) < tol && p.x > d.lo && p.x < d.hi)) || null;
}
function hitWall(p) {
  const tol = Math.max(0.6, 7 / view.scale); let best = null, bd = tol;
  for (const w of Object.values(state.walls)) {
    const r = wallRange(w);
    const along = r.v ? p.y : p.x, across = r.v ? p.x : p.y;
    if (along < r.lo - 0.3 || along > r.hi + 0.3) continue;
    const d = Math.abs(across - r.c); if (d < bd) { bd = d; best = w; }
  }
  return best;
}
const onShellEdge = (p) => { const W = state.shell.w, H = state.shell.h, t = 0.6; return (Math.abs(p.x) < t || Math.abs(p.x - W) < t || Math.abs(p.y) < t || Math.abs(p.y - H) < t) && p.x > -t && p.y > -t && p.x < W + t && p.y < H + t; };

// ---------- pointer ----------
let drag = null, spaceDown = false;
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (ui.in3d) return;
  cv.setPointerCapture(e.pointerId);
  const p = toCell(e), start = { x: e.clientX, y: e.clientY };
  if (e.button === 1 || e.button === 2 || spaceDown) { drag = { mode: 'pan', start, ox: view.ox, oy: view.oy }; return; }
  if (project.head < hist.branch(project).ops.length) toast('Viewing the past: your next edit starts a new branch');
  const f = hitFurn(p);
  if (f) { drag = { mode: 'furn', id: f.f.id, type: f.f.type, dx: p.x - f.f.x, dy: p.y - f.f.y, start, rot: f.f.rot }; return; }
  const d = hitDoor(p);
  if (d) { drag = { mode: 'door', id: d.id, start }; return; }
  const w = hitWall(p);
  if (w) { if (ui.sel !== w.id) { ui.sel = w.id; ui.band = feasibleBand(state, w.id); renderPanel(); paint(); } drag = { mode: 'wall', id: w.id, start, range: slideRange(state, w.id) }; return; }
  if (onShellEdge(p)) { toast('Shell walls, windows, the entry and the stack are locked pins'); drag = null; return; }
  drag = { mode: 'draw', x0: p.x, y0: p.y, start, shift: e.shiftKey };
});
cv.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const p = toCell(e), moved = Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) > 4;
  if (!moved && !drag.moved) return;
  drag.moved = true;
  const W = state.shell.w, H = state.shell.h;
  if (drag.mode === 'pan') { view.ox = drag.ox + e.clientX - drag.start.x; view.oy = drag.oy + e.clientY - drag.start.y; paint(); return; }
  if (drag.mode === 'furn') {
    const x = Math.round(p.x - drag.dx), y = Math.round(p.y - drag.dy);
    ui.deleting = p.x < -3 || p.y < -3 || p.x > W + 3 || p.y > H + 3; ui.sel = drag.id;
    drag.op = { t: 'moveFurn', id: drag.id, type: drag.type, x, y, rot: drag.rot };
    previewOp(drag.op); return;
  }
  if (drag.mode === 'wall') {
    const R = drag.range, raw = Math.round(R.v ? p.x : p.y);
    ui.deleting = R.v ? (p.x < -2 || p.x > W + 2) : (p.y < -2 || p.y > H + 2);
    const to = Math.max(R.lo, Math.min(R.hi, raw));
    drag.op = { t: 'moveWall', id: drag.id, to };
    previewOp(drag.op); return;
  }
  if (drag.mode === 'draw') {
    const dx = p.x - drag.x0, dy = p.y - drag.y0;
    if (Math.abs(dx) >= Math.abs(dy)) { const y = Math.round(drag.y0); ui.draft = { x1: Math.round(Math.min(drag.x0, p.x)), x2: Math.round(Math.max(drag.x0, p.x)), y1: y, y2: y }; }
    else { const x = Math.round(drag.x0); ui.draft = { x1: x, x2: x, y1: Math.round(Math.min(drag.y0, p.y)), y2: Math.round(Math.max(drag.y0, p.y)) }; }
    paint();
  }
});
cv.addEventListener('pointerup', (e) => {
  const d = drag; drag = null; if (!d) return;
  const del = ui.deleting; ui.deleting = false;
  if (d.mode === 'pan') return;
  if (!d.moved) { tap(d, toCell(e)); return; }
  if (d.mode === 'furn') { preview = null; if (del) { ui.sel = null; commit({ t: 'delFurn', id: d.id, type: d.type }); } else if (d.op) commit(d.op); else recompute(); return; }
  if (d.mode === 'wall') { preview = null; if (del) { ui.sel = null; commit({ t: 'delWall', id: d.id }); } else if (d.op && d.op.to !== d.range.cur) commit(d.op); else recompute(); return; }
  if (d.mode === 'draw') {
    const dr = ui.draft; ui.draft = null;
    if (!dr || Math.max(dr.x2 - dr.x1, dr.y2 - dr.y1) < 2) { ui.sel = null; recompute({ keepForks: true }); return; }
    const w = d.shift ? dr : extendToWalls(dr);
    commit({ t: 'addWall', id: rid('w'), ...w });
  }
});
cv.addEventListener('dblclick', (e) => {
  const p = toCell(e), w = hitWall(p); if (!w) return;
  const r = wallRange(w), width = 5, along = r.v ? p.y : p.x;
  if (r.hi - r.lo < width + 1) { toast('This wall is too short for a 30 in door'); return; }
  const at = Math.max(0, Math.min(r.hi - r.lo - width, Math.round(along - r.lo - width / 2)));
  const id = rid('d'); ui.sel = id;
  commit({ t: 'addDoor', id, wall: w.id, at, width, swing: 1, hinge: 0 });
});
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const zoom = e.ctrlKey || (Math.abs(e.deltaY) >= 40 && e.deltaX === 0);
  if (zoom) {
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), ns = Math.max(3, Math.min(60, view.scale * k));
    view.ox = mx - (mx - view.ox) * (ns / view.scale); view.oy = my - (my - view.oy) * (ns / view.scale); view.scale = ns;
  } else { view.ox -= e.deltaX; view.oy -= e.deltaY; }
  paint();
}, { passive: false });

function tap(d, p) {
  if (d.mode === 'furn' || d.mode === 'wall') { ui.sel = d.id; recompute({ keepForks: true }); return; }
  if (d.mode === 'door') {
    const dr = state.doors[d.id]; ui.sel = d.id;
    const seq = [[dr.swing, 1 - dr.hinge], [-dr.swing, dr.hinge]];
    const [swing, hinge] = dr.hinge === 0 ? seq[0] : seq[1];
    commit({ t: 'setDoor', id: d.id, set: { swing, hinge } }); return;
  }
  ui.sel = null; recompute({ keepForks: true });
}

// A swipe across a room splits it: extend the new wall to the walls it meets.
function extendToWalls(dr) {
  const W = A.W, H = A.H, { vE, hE } = A;
  if (dr.y1 === dr.y2) {
    const y = dr.y1; if (y <= 0 || y >= H) return dr;
    const blocked = (x) => (y - 1 >= 0 && vE[x * H + y - 1]) || (y < H && vE[x * H + y]);
    let a = dr.x1, b = dr.x2;
    while (a > 0 && !blocked(a)) a--; while (b < W && !blocked(b)) b++;
    return { x1: a, y1: y, x2: b, y2: y };
  }
  const x = dr.x1; if (x <= 0 || x >= W) return dr;
  const blocked = (y) => (x - 1 >= 0 && hE[y * W + x - 1]) || (x < W && hE[y * W + x]);
  let a = dr.y1, b = dr.y2;
  while (a > 0 && !blocked(a)) a--; while (b < H && !blocked(b)) b++;
  return { x1: x, y1: a, x2: x, y2: b };
}

// ---------- tray ----------
function buildTray() {
  const groups = {};
  for (const [type, def] of Object.entries(CATALOG)) (groups[def.group] ||= []).push([type, def]);
  $('tray').innerHTML = Object.entries(groups).map(([g, items]) => `<div class="tg">${g}</div>` + items.map(([t, d]) =>
    `<button class="ti-btn" data-type="${t}" title="Drag onto the plan">${d.name}<span>${Math.round(d.w)}×${Math.round(d.d)} in</span></button>`).join('')).join('');
  $('tray').querySelectorAll('.ti-btn').forEach((b) => b.addEventListener('pointerdown', (e) => startNew(e, b.dataset.type)));
}
function startNew(e, type) {
  e.preventDefault();
  const def = CATALOG[type], start = { x: e.clientX, y: e.clientY };
  let op = null;
  const move = (ev) => {
    const r = cv.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) { op = null; preview = null; paint(); return; }
    const p = toCell(ev);
    op = { t: 'addFurn', id: op?.id || rid('f'), type, x: Math.round(p.x - def.w / 12), y: Math.round(p.y - def.d / 12), rot: 0 };
    previewOp(op);
  };
  const up = (ev) => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
    if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) { placeFree(type); return; }
    preview = null;
    const W = state.shell.w, H = state.shell.h;
    if (op && op.x > -2 && op.y > -2 && op.x < W && op.y < H) { ui.sel = op.id; commit(op); } else paint();
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}
function placeFree(type) {
  // tap on a tray item: drop it at the first spot near the middle where it fits
  const W = state.shell.w, H = state.shell.h, def = CATALOG[type];
  const cx = Math.round(W / 2), cy = Math.round(H / 2), id = rid('f');
  for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const op = { t: 'addFurn', id, type, x: cx + dx - Math.round(def.w / 12), y: cy + dy - Math.round(def.d / 12), rot: 0 };
    const s = cloneState(state); applyOp(s, op);
    const a = analyze(s);
    if (!a.checks.some((c) => c.furn === id && c.level === 'hard')) { ui.sel = id; commit(op); return; }
  }
  toast(`No free spot for the ${def.name.toLowerCase()}; drag it in instead`);
}

// ---------- keyboard ----------
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { spaceDown = true; e.preventDefault(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return; }
  if (e.key === 'Escape') { ui.sel = null; recompute({ keepForks: true }); }
  if (e.key === 'Delete' || e.key === 'Backspace') delSelected();
  if (e.key === 'r' || e.key === 'R') rotateSelected();
  if (e.key === '3') toggle3D();
  if (e.key === 'f' && !e.metaKey) doFork();
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key] && ui.sel) {
    e.preventDefault(); const [dx, dy] = arrows[e.key];
    const f = state.furn[ui.sel], w = state.walls[ui.sel];
    if (f) commit({ t: 'moveFurn', id: f.id, type: f.type, x: f.x + dx, y: f.y + dy, rot: f.rot });
    if (w) { const R = slideRange(state, w.id), to = R.cur + (R.v ? dx : dy); if (to !== R.cur && to >= R.lo && to <= R.hi) commit({ t: 'moveWall', id: w.id, to }); }
  }
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });

function delSelected() {
  const id = ui.sel; if (!id) return; ui.sel = null;
  if (state.furn[id]) commit({ t: 'delFurn', id, type: state.furn[id].type });
  else if (state.walls[id]) commit({ t: 'delWall', id });
  else if (state.doors[id]) commit({ t: 'delDoor', id });
}
function rotateSelected() {
  const f = state.furn[ui.sel]; if (!f) return;
  const p = A.furn.find((x) => x.f.id === f.id), cx = p.cx, cy = p.cy;
  const s = cloneState(state); s.furn[f.id].rot = (f.rot + 1) % 4;
  const q = analyze(s).furn.find((x) => x.f.id === f.id);
  commit({ t: 'moveFurn', id: f.id, type: f.type, x: Math.round(f.x + cx - q.cx), y: Math.round(f.y + cy - q.cy), rot: (f.rot + 1) % 4 });
}
function doUndo() { hist.undo(project); preview = null; recompute(); }
function doFork() { const b = hist.fork(project); toast(`Forked: ${b.name}`); recompute(); }

// ---------- top bar ----------
function renderTop() {
  const a = current().A, m = a.metrics;
  $('unitHeader').textContent = a.header;
  // dots carry meaning: red = problems (break a rule), amber = warnings, grey = none
  $('hud').innerHTML = [
    [`${a.hard}`, a.hard ? 'red' : 'green', `${a.hard} problem${a.hard === 1 ? '' : 's'}: breaks a rule`],
    [`${a.soft}`, a.soft ? 'amber' : '', `${a.soft} warning${a.soft === 1 ? '' : 's'}`],
    [`${Math.round(m.gross)} sf`, '', 'Gross area'],
    [`${Math.round(m.efficiency * 100)}%`, '', `Efficiency · hall ${Math.round(m.circulation)} sf`],
    [`${m.newRisers} riser${m.newRisers === 1 ? '' : 's'}`, m.newRisers ? 'amber' : '', 'New plumbing risers'],
  ].map(([v, c, t], i) => `<span title="${t}">${i < 2 || c ? `<i class="${c}"></i>` : ''}${v}</span>`).join('');
}

// ---------- right panel ----------
function renderPanel() {
  renderForks(); renderBranches();
  const el = $('sel');
  const id = ui.sel;
  if (id && state.walls[id]) {
    const w = state.walls[id], r = wallRange(w), len = (r.hi - r.lo) * 6, why = ui.band && wallWhy(ui.band);
    const list = (arr) => arr.length ? arr.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('') : '';
    const dirs = r.v ? ['left', 'right'] : ['up', 'down'];
    const sideTxt = (sd, dir) => sd.blocked ? `<p class="muted">Can't move ${dir}: a joined wall stops it.</p>` :
      (sd.breaks.length ? `<p>Moving ${dir} 6 in breaks:</p><ul>${list(sd.breaks)}</ul>` : `<p class="muted">Moving ${dir} 6 in breaks nothing.</p>`) +
      (sd.fixes.length ? `<p>…and fixes:</p><ul>${list(sd.fixes.map((c) => ({ ...c, level: 'fix' })))}</ul>` : '');
    el.innerHTML = `<h3>Wall · ${ftIn(len)}</h3>
      <div class="legend"><i class="g"></i>works <i class="a"></i>works, worse <i class="r"></i>breaks something</div>
      <h4>Why is it here?</h4>${why ? sideTxt(why.minus, dirs[0]) + sideTxt(why.plus, dirs[1]) : ''}
      <div class="row"><button id="bDoor">Add door</button><button id="bDelW">Delete</button></div>
      <p class="hint">Drag the wall to slide it. Drag it off the plan to delete. Double-click a wall to add a door.</p>`;
    $('bDelW').onclick = delSelected;
    $('bDoor').onclick = () => { const width = 5; if (r.hi - r.lo < width + 1) return toast('Too short for a door'); const did = rid('d'); ui.sel = did; commit({ t: 'addDoor', id: did, wall: id, at: Math.floor((r.hi - r.lo - width) / 2), width, swing: 1, hinge: 0 }); };
    return;
  }
  if (id && state.furn[id]) {
    const p = A.furn.find((x) => x.f.id === id), mine = A.checks.filter((c) => c.furn === id);
    el.innerHTML = `<h3>${p.def.name}</h3><p class="muted">${p.def.w} × ${p.def.d} in · in ${p.room ? p.room.name : 'no room'}</p>
      <h4>Clearances</h4><ul>${p.zones.map((z) => { const R = RULES[z.rule]; const st = z.state === 'hard' ? 'hard' : z.state === 'soft' ? 'soft' : 'fix';
        return `<li class="${st}">${esc(R.text)}: ${R.hard} in${R.soft > R.hard ? ` (comfortable ${R.soft})` : ''}<small>${esc(R.source)} · ${R.status}</small></li>`; }).join('')}</ul>
      ${mine.length ? `<h4>Issues</h4><ul>${mine.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('')}</ul>` : ''}
      ${p.wake ? wakePanel(p) : ''}
      <div class="row"><button id="bRot">Rotate (R)</button><button id="bDelF">Delete</button></div>`;
    $('bRot').onclick = rotateSelected; $('bDelF').onclick = delSelected;
    if (p.wake) {
      const f = state.furn[id];
      $('wakeT').onchange = (e) => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) commit({ t: 'setFurn', id, type: f.type, set: { wake: h * 60 + (m || 0) }, label: `Wake time set to ${clock(h * 60 + (m || 0))}` }); };
      $('wakeP').onchange = (e) => commit({ t: 'setFurn', id, type: f.type, set: { sun: e.target.value }, label: e.target.value === 'avoid' ? 'Sleeper avoids morning sun' : 'Sleeper wants morning sun' });
      el.querySelectorAll('[data-seek]').forEach((b) => (b.onclick = () => { const [se, m] = b.dataset.seek.split(':').map(Number); ui.sun = { season: se, minutes: m }; if (!ui.lens.sun) setLens('sun', true); else recompute({ keepForks: true }); }));
    }
    return;
  }
  if (id && state.doors[id]) {
    const d = state.doors[id];
    el.innerHTML = `<h3>Door · ${d.width * 6} in</h3><div class="row">
      <button id="bSw">Flip swing</button><button id="bHi">Flip hinge</button></div>
      <div class="row"><button data-w="4">24 in</button><button data-w="5">30 in</button><button data-w="6">36 in</button><button id="bDelD">Delete</button></div>
      <p class="hint">Tap a door on the plan to cycle its swing and hinge.</p>`;
    $('bSw').onclick = () => commit({ t: 'setDoor', id, set: { swing: -d.swing } });
    $('bHi').onclick = () => commit({ t: 'setDoor', id, set: { hinge: 1 - d.hinge } });
    el.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => commit({ t: 'setDoor', id, set: { width: +b.dataset.w } })));
    $('bDelD').onclick = delSelected;
    return;
  }
  // unit summary
  const issues = [...A.checks].filter((c) => c.tag !== 'access' || ui.lens.access).sort((a, b) => (a.level === 'hard' ? 0 : 1) - (b.level === 'hard' ? 0 : 1));
  const st = site();
  el.innerHTML = `<h3>Site</h3><div class="row"><select id="place" style="width:auto">${PLACES.map((pl, i) => `<option value="${i}" ${pl.place === st.place ? 'selected' : ''}>${pl.place}</option>`).join('')}</select>
    <button id="nL" class="rot" title="Turn north 45° anticlockwise" aria-label="Turn north 45° anticlockwise"><svg viewBox="0 0 20 20"><path d="M5 9a6 6 0 1 1 2 5M5 4v5h5"/></svg></button><span class="lab">Plan up faces ${compass(st.north)} (${Math.round(st.north)}°)</span><button id="nR" class="rot" title="Turn north 45° clockwise" aria-label="Turn north 45° clockwise"><svg viewBox="0 0 20 20"><path d="M15 9a6 6 0 1 0-2 5M15 4v5h-5"/></svg></button></div>
  <h3>Rooms</h3><ul class="rooms">${A.rooms.filter((r) => r.area >= 6).map((r) => `<li><span>${r.name}</span><b>${Math.round(r.area)} sf</b></li>`).join('')}</ul>
    <h3>Issues</h3>${issues.length ? `<ul class="issues">${issues.map((c) => `<li class="${c.level}" data-key="${c.key}">${esc(c.msg)}<small>${esc(RULES[c.rule]?.source || '')}${RULES[c.rule]?.status ? ' · ' + RULES[c.rule].status : ''}</small></li>`).join('')}</ul>` : '<p class="muted">No issues. Everything checks out.</p>'}`;
  $('place').onchange = (e) => { const pl = PLACES[+e.target.value]; commit({ t: 'setSite', set: { ...pl }, label: `Location set to ${pl.place}` }); };
  const turn = (d) => { const n = (((st.north + d) % 360) + 360) % 360; commit({ t: 'setSite', set: { north: n }, label: `Set north: plan up faces ${compass(n)}` }); };
  $('nL').onclick = () => turn(-45); $('nR').onclick = () => turn(45);
  el.querySelectorAll('.issues li').forEach((li) => li.addEventListener('click', () => {
    const c = A.checks.find((x) => x.key === li.dataset.key); ui.flash = c.key; if (c.furn) ui.sel = c.furn; renderPanel(); paint();
    setTimeout(() => { ui.flash = null; paint(); }, 1400);
  }));
}

function wakePanel(p) {
  const w = p.wake, hh = String(Math.floor(w.wake / 60)).padStart(2, '0'), mm = String(w.wake % 60).padStart(2, '0');
  const strip = (se, si) => `<div class="strip"><span>${se.label}</span><div>${se.slots.map((sl) => `<i class="${!sl.up ? 'dark' : sl.eyes ? 'eyes' : sl.lit ? 'lit' : sl.room ? 'room' : ''}" data-seek="${si}:${sl.m}" title="${clock(sl.m)}${sl.eyes ? ': sun in your eyes' : sl.lit ? ': sun on you' : sl.room ? ': sun in the room' : !sl.up ? ': before sunrise' : ''}"></i>`).join('')}</div><b class="${se.eyes ? 'r' : ''}">${se.eyes ? se.eyes + ' min' : '0'}</b></div>`;
  return `<h4>Who sleeps here</h4>
    <div class="row"><label class="lab">Wakes at <input id="wakeT" type="time" value="${hh}:${mm}" step="600"></label>
    <select id="wakeP" style="width:auto"><option value="avoid" ${w.pref === 'avoid' ? 'selected' : ''}>Avoids morning sun</option><option value="welcome" ${w.pref === 'welcome' ? 'selected' : ''}>Wants morning sun</option></select></div>
    <h4>Sun in your eyes, an hour either side of waking</h4>
    <div class="strips">${w.seasons.map(strip).join('')}<div class="strip ax"><span></span><div><em>${clock(w.wake - 60)}</em><em>${clock(w.wake)}</em><em>${clock(w.wake + 60)}</em></div><b></b></div></div>
    <div class="legend"><i class="e"></i>in your eyes <i class="l"></i>on you <i class="m"></i>in the room</div>
    <p class="hint">Tap a slot to see that moment on the plan. ${site().place} · eye ${RULES.eyeInBed.value} in · window ${RULES.windowSill.value}–${RULES.windowHead.value} in (assumed). An occupant rule, not code.</p>`;
}
function site() { return A.site; }

function renderForks() {
  const el = $('forks'); if (!el) return;
  if (ui.sel) { el.innerHTML = ''; return; }
  const scrubbing = project.head < hist.branch(project).ops.length;
  el.innerHTML = `<h3>Ghost forks</h3>` + (scrubbing ? '<p class="muted">Suggestions appear at the latest step.</p>' :
    forks.length ? forks.map((f, i) => `<div class="fork"><b>${esc(f.label)}</b>
      ${f.fixes.slice(0, 2).map((x) => `<small class="fix">Fixes: ${esc(x)}</small>`).join('')}
      ${f.risers < 0 ? `<small class="fix">One riser fewer</small>` : ''}
      ${f.adds.slice(0, 1).map((x) => `<small class="soft">Costs: ${esc(x)}</small>`).join('')}
      <div class="row"><button data-apply="${i}">Apply</button><button data-forkwith="${i}">Fork with it</button></div></div>`).join('')
    : '<p class="muted">Looking for nearby moves that score better…</p>');
  el.querySelectorAll('[data-apply]').forEach((b) => (b.onclick = () => commit(forks[+b.dataset.apply].op)));
  el.querySelectorAll('[data-forkwith]').forEach((b) => (b.onclick = () => { const f = forks[+b.dataset.forkwith]; hist.fork(project, f.label); commit(f.op); }));
}

const metricCache = new Map();
function branchSummary(b) {
  const key = b.id + ':' + b.ops.length;
  if (!metricCache.has(key)) {
    const p = { ...project, current: b.id, head: b.ops.length };
    metricCache.set(key, analyze(hist.stateAt(p)));
  }
  return metricCache.get(key);
}
function renderBranches() {
  const el = $('branches'); if (!el) return;
  const rows = hist.tree(project);
  el.innerHTML = `<h3>Branches</h3><ul class="tree">${rows.map(({ b, depth }) => { const a = branchSummary(b);
      return `<li class="${b.id === project.current ? 'cur' : ''}" data-b="${b.id}" style="padding-left:${8 + depth * 14}px">
        <span>${depth ? '└ ' : ''}${esc(b.name)}</span><small>${a.header} · ${a.hard} problems · ${Math.round(a.metrics.efficiency * 100)}%</small>
        ${b.id !== 'main' ? `<button class="x" data-del="${b.id}" aria-label="Delete branch">×</button>` : ''}</li>`; }).join('')}</ul>
    <div class="row"><button id="bFork2">Fork here</button><button id="bBlank">Blank branch</button><button id="bSample">Sample</button></div>
    <h3>Compare</h3><select id="cmp"><option value="">Compare this branch with…</option>${rows.filter(({ b }) => b.id !== project.current).map(({ b }) => `<option value="${b.id}" ${compareWith === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
    <ul id="diff" class="diff"></ul>`;
  el.querySelectorAll('.tree li').forEach((li) => li.addEventListener('click', (e) => {
    if (e.target.dataset.del) { hist.removeBranch(project, e.target.dataset.del); recompute(); return; }
    hist.switchTo(project, li.dataset.b); ui.sel = null; recompute();
  }));
  $('bFork2').onclick = doFork;
  $('bBlank').onclick = () => { project.head = 0; hist.fork(project, 'blank shell'); recompute(); toast('A blank branch from the empty shell. Your other branches are kept.'); };
  $('bSample').onclick = () => { project.head = 0; const b = hist.fork(project, 'sample layout'); b.ops.push(...sampleOps()); project.head = b.ops.length; ui.sel = null; recompute(); toast('Sample layout loaded as a new branch'); };
  $('cmp').onchange = (e) => { compareWith = e.target.value; renderDiff(); };
  renderDiff();
}
function renderDiff() {
  const el = $('diff'); if (!el) return;
  const other = project.branches[compareWith];
  if (!other) { el.innerHTML = ''; return; }
  el.innerHTML = hist.diffSentences(A, branchSummary(other)).map((t) => `<li>${esc(t)}</li>`).join('');
}

// ---------- timeline ----------
let playTimer = null;
function renderTimeline() {
  const b = hist.branch(project), n = b.ops.length, h = project.head;
  const t = $('scrub'); t.max = n; t.value = h;
  const last = h > 0 ? describeOp(b.ops[h - 1], names) : 'Empty shell';
  $('stepLabel').textContent = `${h} / ${n} · ${last}`;
  $('crumb').textContent = `test shell / ${b.name} · step ${h}`;
  $('pastHint').hidden = h >= n;
}
$('scrub').addEventListener('input', (e) => { project.head = +e.target.value; preview = null; recompute(); });
$('play').addEventListener('click', () => {
  if (playTimer) { stopPlay(); return; }
  if (project.head >= hist.branch(project).ops.length) project.head = 0;
  playIcon(true);
  playTimer = setInterval(() => {
    if (project.head >= hist.branch(project).ops.length) { stopPlay(); return; }
    project.head++; recompute();
  }, 450);
});

const PLAY = '<svg viewBox="0 0 20 20"><path d="M6 4l10 6-10 6z"/></svg>', PAUSE = '<svg viewBox="0 0 20 20"><path d="M5 4h3v12H5zM12 4h3v12h-3z"/></svg>';
function playIcon(on) { const b = $('play'); b.innerHTML = on ? PAUSE : PLAY; b.title = on ? 'Pause' : 'Play the story'; }
function stopPlay() { clearInterval(playTimer); playTimer = null; playIcon(false); }

// ---------- lenses & buttons ----------
function setLens(k, on) { ui.lens[k] = on; document.querySelector(`[data-lens="${k}"]`)?.classList.toggle('on', on); recompute({ keepForks: true }); }
document.querySelectorAll('[data-lens]').forEach((b) => {
  b.classList.toggle('on', ui.lens[b.dataset.lens]);
  b.addEventListener('click', () => setLens(b.dataset.lens, !ui.lens[b.dataset.lens]));
});

// ---------- sun bar ----------
const PLACES = [
  { place: 'Columbus, Ohio', lat: 39.9612, lon: -82.9988, tz: 'America/New_York' },
  { place: 'Cincinnati, Ohio', lat: 39.1031, lon: -84.512, tz: 'America/New_York' },
  { place: 'Lagos, Nigeria', lat: 6.5244, lon: 3.3792, tz: 'Africa/Lagos' },
  { place: 'Bangui, Central African Republic', lat: 4.3947, lon: 18.5582, tz: 'Africa/Bangui' },
  { place: 'London, UK', lat: 51.5072, lon: -0.1276, tz: 'Europe/London' },
];
let sunPlay = null;
function renderSunBar() {
  const bar = $('sunbar'); bar.hidden = !ui.lens.sun || ui.in3d; if (bar.hidden) return;
  const n = current().A.sunNow; if (!n) return;
  const t = sunTimes(site(), n.season);
  $('sunSeasons').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.se === ui.sun.season));
  $('sunT').value = ui.sun.minutes;
  $('sunLab').textContent = clock(ui.sun.minutes);
  $('sunInfo').textContent = n.up ? `Sun ${Math.round(n.alt)}° up, from the ${compass(n.az)} · rises ${t.rise != null ? clock(t.rise) : '–'}` : `Sun is down · rises ${t.rise != null ? clock(t.rise) : '–'}, sets ${t.set != null ? clock(t.set) : '–'}`;
}
$('sunSeasons').innerHTML = SEASONS.map((se, i) => `<button data-se="${i}">${se.label}</button>`).join('');
$('sunSeasons').querySelectorAll('button').forEach((b) => (b.onclick = () => { ui.sun.season = +b.dataset.se; recompute({ keepForks: true }); }));
$('sunT').addEventListener('input', (e) => { ui.sun.minutes = +e.target.value; A = analyze(state, aopts()); paint(); renderSunBar(); });
$('sunPlay').onclick = () => {
  if (sunPlay) { clearInterval(sunPlay); sunPlay = null; $('sunPlay').textContent = 'Play the day'; return; }
  $('sunPlay').textContent = 'Pause'; if (ui.sun.minutes >= 1200) ui.sun.minutes = 300;
  sunPlay = setInterval(() => { ui.sun.minutes += 10; if (ui.sun.minutes > 1200) { clearInterval(sunPlay); sunPlay = null; $('sunPlay').textContent = 'Play the day'; return; } A = analyze(state, aopts()); paint(); renderSunBar(); }, 120);
};
function toggle3D() {
  ui.in3d = !ui.in3d;
  $('view3d').hidden = !ui.in3d; $('b3d').classList.toggle('on', ui.in3d); $('bCut').hidden = !ui.in3d;
  if (ui.in3d) { v3d ||= create3DLazy(); if (!v3d) { ui.in3d = false; $('view3d').hidden = true; $('b3d').classList.remove('on'); $('bCut').hidden = true; toast('3D is still loading, try again'); return; } } else v3d?.hide();
  renderAll();
}
let create3DLazy = () => null;
$('b3d').onclick = toggle3D;
$('bCut').onclick = () => { ui.cut = !ui.cut; $('bCut').classList.toggle('on', ui.cut); renderAll(); };
$('bUndo').onclick = doUndo;
$('bFit').onclick = () => { fit(); paint(); };
$('bExport').onclick = () => {
  const blob = new Blob([JSON.stringify({ graph: state, project }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `stroom-${hist.branch(project).name.replace(/\W+/g, '-')}.json`; a.click();
};
$('bImport').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text()); const p = data.project || data;
    if (!p.branches || !p.shell || !p.branches.main) throw new Error('shape');
    project = p; ui.sel = null; recompute(); toast('Project imported');
  } catch { toast("That file isn't a Stroom project"); }
};

// ---------- misc ----------
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function ftIn(inches) { const f = Math.floor(inches / 12), i = inches % 12; return i ? `${f}′-${i}″` : `${f}′`; }

window.addEventListener('resize', () => { fit(); renderAll(); v3d?.resize(); });

import('./view3d.js').then((m) => { create3DLazy = () => m.create3D($('view3d')); }).catch(() => { create3DLazy = () => null; });

buildTray();
state = hist.stateAt(project);
fit();
recompute();
window.__rg = { get project() { return project; }, get A() { return A; }, get state() { return state; }, ui, commit, recompute };
