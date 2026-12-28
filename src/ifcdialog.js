// ifcdialog.js: the Export IFC window (2026-12-19). It shows the plan ifc.js made (what goes, what is simplified, what stays) and
// saves a file only when asked. Cancel, Esc or a click outside closes it at any time, also while the file is being written.
import { shapesOf as solidsOf, footOf, planOf } from './carve.js';
import { writeIFC, lineOf } from './ifc.js';
import { footOfMember } from './framing.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function openIFC({ picked, levelName, notes, toast, save, state, A, plan }) {
  if (document.getElementById('ifcDlg')) return;
  const walls = picked.filter((id) => state.walls[id]), was = document.activeElement, root = document.createElement('div'), $ = (q) => root.querySelector(q);
  let part = walls.length > 0, now = null, job = null;
  root.id = 'ifcDlg'; root.className = 'ifc'; root.innerHTML = `<div class="ifc-card" role="dialog" aria-modal="true" aria-labelledby="ifcT">
    <header><b id="ifcT">Export IFC</b><span class="ifc-tag">Experimental</span><button class="ic" id="ifcX" aria-label="Close" title="Close (Esc)">×</button></header>
    <div class="ifc-scope" role="radiogroup" aria-label="What to export">
      <button class="seg" role="radio" data-part="1" ${walls.length ? '' : 'disabled'}>Selected walls${walls.length ? ` · ${walls.length}` : ''}</button>
      <button class="seg" role="radio" data-part="">${esc(levelName)}, whole level</button><span class="mut">${walls.length ? 'Doors and windows come with their wall.' : 'To export part of a level, select its walls first.'}</span></div>
    <div class="ifc-body"><div class="ifc-plan"></div><div class="ifc-lists"></div></div>
    <footer><span class="mut" id="ifcNote">IFC4, millimetres. Opened in Blender so far. Not tested in Revit or Archicad.</span><button class="ghostbtn" id="ifcNo">Cancel</button><button class="pill" id="ifcGo">Save IFC file</button></footer></div>`;
  const list = (cls, title, items, empty) => `<section class="${cls}"><h3>${title}</h3>${items.length ? `<ul>${items.map((o) => `<li><b>${esc(lineOf(o))}</b>${o.why ? `<span>${esc(o.why)}</span>` : ''}</li>`).join('')}</ul>` : `<p class="mut">${empty}</p>`}</section>`;
  function show() {
    now = plan(part ? picked : null);
    root.querySelectorAll('[data-part]').forEach((b) => { const on = !!b.dataset.part === part; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    $('.ifc-plan').innerHTML = sketch(now, state, A);
    $('.ifc-lists').innerHTML = (now.stop ? `<p class="ifc-stop" role="alert">${esc(now.stop)}</p>` : '') + list('go', 'In the file', now.inFile, 'Nothing') + list('no', 'Left out', now.out, 'Nothing') + list('mid', 'Simplified', now.simpler, 'Nothing')
      + (notes.length ? `<section class="note"><h3>Good to know</h3><ul>${notes.map((n) => `<li><span>${esc(n)}</span></li>`).join('')}</ul></section>` : '');
    $('#ifcGo').disabled = !!now.stop;
  }
  const others = [...document.body.children]; others.forEach((e) => { e.inert = true; });
  const close = () => { job?.abort(); window.removeEventListener('keydown', key, true); others.forEach((e) => { e.inert = false; }); root.remove(); was?.focus?.(); };
  const key = (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } };      // the editor's own keys rest while this is open
  window.addEventListener('keydown', key, true);
  root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); });
  root.querySelectorAll('[data-part]').forEach((b) => (b.onclick = () => { if (job) return; part = !!b.dataset.part; show(); }));
  $('#ifcX').onclick = $('#ifcNo').onclick = close;
  $('#ifcGo').onclick = async () => {
    if (job || now.stop) return; const mine = (job = new AbortController()), go = $('#ifcGo'), p = now; go.disabled = true; go.textContent = 'Writing…'; $('#ifcNote').classList.remove('bad');
    try {
      let last = performance.now();
      const text = await writeIFC(p, { signal: mine.signal, onStep: (n, all) => { if (performance.now() - last < 40) return null; go.textContent = `Writing ${Math.round((n / all) * 100)}%`; return new Promise((r) => setTimeout(() => { last = performance.now(); r(); }, 0)); } });      // the page gets a turn, so Cancel works
      if (mine.signal.aborted) return;
      const file = `${levelName}${p.part ? ' part' : ''}`.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'level';
      save(new Blob([text], { type: 'application/x-step' }), `stroom-${file}.ifc`); close(); toast(`Saved stroom-${file}.ifc`);
    } catch (e) {
      if (mine.signal.aborted) return;
      console.warn('IFC export', e); $('#ifcNote').textContent = `No file was saved. ${e.message}`; $('#ifcNote').classList.add('bad'); go.textContent = 'Try again'; go.disabled = false; job = null;
    }
  };
  document.body.append(root); show(); ($('#ifcGo').disabled ? $('#ifcNo') : $('#ifcGo')).focus();
}

// the level as a small plan: dark = in the file, blue = glass in the file, dashed amber = left out
function sketch(plan, state, A) {
  if (!plan.gross) return '';
  const d = (rings) => rings.map((r) => `M${r.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L')}Z`).join(''), line = (P, close) => `M${P.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L')}${close ? 'Z' : ''}`;
  const inF = new Map(plan.walls.map((x) => [x.w.id, x])), opens = new Set(plan.opens.filter((o) => !o.bare).map((o) => o.g.id)); let a = Infinity, b0 = Infinity, c = -Infinity, e = -Infinity, pale = '', dark = '', glass = '', out = '', leaf = '';
  for (const [id, g] of plan.net.walls) { for (const r of g.rings.concat(g.openings.flatMap((o) => o.rings || []))) for (const [x, y] of r) { a = Math.min(a, x); b0 = Math.min(b0, y); c = Math.max(c, x); e = Math.max(e, y); }
    if (!inF.has(id)) pale += d([...g.rings, ...g.openings.flatMap((o) => (o.mullions ? o.rings : []))]); else if (inF.get(id).as === 'glass') { glass += d(g.openings.filter((o) => String(o.id).startsWith('gl:')).flatMap((o) => o.rings)); dark += d(g.rings); } else dark += d(g.rings); }
  // shapes: their cut faces, or the ground they cover where they lie under or over the plan's cut; a cut is seen by what it leaves out
  for (const b of solidsOf(state).bodies) { const R = b.ids.flatMap((i) => (state.shapes[i] ? footOf(state.shapes[i]) : [])); for (const r of R) for (const [x, y] of r) { a = Math.min(a, x); b0 = Math.min(b0, y); c = Math.max(c, x); e = Math.max(e, y); } const cut = planOf(b.mesh).cut; if (b.ground) leaf += R.map((r) => line(r, true)).join(''); else if (!plan.shapes.includes(b)) pale += d(cut); else if (cut.length) dark += d(cut); else leaf += R.map((r) => line(r, true)).join(''); }
  // columns are cut by the plan, beams are over it: both by the ground they cover
  for (const id of [...Object.keys(state.columns || {}), ...Object.keys(state.beams || {})]) { const R = footOfMember(state, id).filter((r) => r.length > 2); for (const r of R) for (const [x, y] of r) { a = Math.min(a, x); b0 = Math.min(b0, y); c = Math.max(c, x); e = Math.max(e, y); } const p = R.map((r) => line(r, true)).join(''); if (!(plan.members || []).some((b) => b.id === id)) out += p; else if (state.columns?.[id]) dark += p; else leaf += p; }
  if (a === Infinity) return '';
  for (const r of plan.slab || []) for (const [x, y] of r) { a = Math.min(a, x); b0 = Math.min(b0, y); c = Math.max(c, x); e = Math.max(e, y); }
  for (const g of A.doors) if (!g.entry && g.tip) for (const [x, y] of [g.tip, g.twin?.tip || g.tip]) { a = Math.min(a, x); b0 = Math.min(b0, y); c = Math.max(c, x); e = Math.max(e, y); }
  for (const g of [...A.doors, ...A.wins]) { if (g.virtual || g.entry || !g.P) continue; const yes = opens.has(g.id), q = g.arc ? line([g.hingeP, ...g.arc]) + (g.twin ? line([g.twin.hingeP, ...g.twin.arc]) : '') : line(g.P); if (yes) leaf += q; else out += q; }
  if (!plan.part) { for (const f of A.furn) out += line([[f.fp.x, f.fp.y], [f.fp.x + f.fp.w, f.fp.y], [f.fp.x + f.fp.w, f.fp.y + f.fp.h], [f.fp.x, f.fp.y + f.fp.h]], true); for (const s of A.stairs || []) if (s.outline) out += line(s.outline, true); }
  const m = Math.max(c - a, e - b0) * 0.04 + 1;
  return `<svg viewBox="${a - m} ${b0 - m} ${c - a + 2 * m} ${e - b0 + 2 * m}" role="img" aria-label="Plan of what goes in the file"><path class="slab" d="${plan.slab ? d(plan.slab) : ''}"/><path class="pale" d="${pale}"/><path class="gl" d="${glass}"/><path class="dk" d="${dark}"/><path class="lf" d="${leaf}"/><path class="xx" d="${out}"/></svg>
    <p class="ifc-key"><i class="k1"></i>in the file <i class="k2"></i>glass ${out ? '<i class="k3"></i>left out' : ''}${pale ? ' <i class="k4"></i>not selected' : ''}</p>`;
}
