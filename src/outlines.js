// outlines.js: the part of the elevation that draws outlines corner by corner, puts more of them at other depths, and divides one with a frame (2026-12-21).
//
// It knows no kinds of thing: an outline is corners and bends, a shape is what lies between outlines (form.js), a frame is posts and rails. Everything it does
// is an op tried and kept by elevation.js, and everything that can be dragged can be typed.
import { outline, facets, asShape, editable, widthIn } from './profile.js';
import { asEnd, endOutline, ridges, FRAME0, framed, glassAt, isSolid, JOINS } from './form.js';
import { doorIn } from './openings.js';
import { CELL_IN } from './walls.js';
import { fmtIn, parseLength } from './units.js';
import { rid } from './model.js';

const r6 = (v) => Math.round(v * 1e6) / 1e6, sgn = (v) => (v < -1e-6 ? '−' : '') + fmtIn(Math.abs(v)), read = (t) => { const s = t.trim(), n = /^[-−]/.test(s), v = parseLength(s.replace(/^[-−+]\s*/, ''))?.inches; return v == null ? null : n ? -v : v; };
// corners with how far each edge bows out (sag, inches, to the right of the way round), which stays when a corner moves
const bent = (v) => v.map((c, i) => { const b = v[(i + 1) % v.length].p, x = b[0] - c.p[0], y = b[1] - c.p[1], l = Math.hypot(x, y) || 1; return { id: c.id, p: [...c.p], sag: c.mid ? ((c.mid[0] - (c.p[0] + b[0]) / 2) * y - (c.mid[1] - (c.p[1] + b[1]) / 2) * x) / l : 0 }; });
const middle = (v, i) => { const a = v[i], b = v[(i + 1) % v.length].p, x = b[0] - a.p[0], y = b[1] - a.p[1], l = Math.hypot(x, y) || 1; return [(a.p[0] + b[0]) / 2 + (a.sag * y) / l, (a.p[1] + b[1]) / 2 - (a.sag * x) / l]; };
const corners = (v) => v.map((c, i) => ({ id: c.id || rid('c'), p: c.p, ...(Math.abs(c.sag) > 0.02 ? { mid: middle(v, i) } : {}) }));

// c: what elevation.js lends: { g, X, Z, V(), T(), L(), H(), flip(), only(), row(o), cur(), change, keep, tryIt, refresh, paint, toast, hits(), made(shape) }
export function outlineEditor(c) {
  const BLUE = c.blue || '#1f6feb';
  let face = 'own', edit = false, at = null, bar = null, whose = null, pen = null;
  const own = (o) => { if (whose !== o?.id) { whose = o?.id; face = 'own'; edit = false; at = null; bar = null; } if (o && face !== 'own' && !o.outs?.some((e) => e.id === face)) { face = 'own'; at = null; } };
  const end = (o) => (face === 'own' ? null : o.outs.find((e) => e.id === face)), lineOf = (o, f = face) => (f === 'own' ? outline(o) : endOutline(o, o.outs.find((e) => e.id === f)));
  const inner = (o, e) => { const all = [isSolid(o) ? 0 : glassAt(o, c.T()), ...o.outs.map((q) => q.d)]; return e.d > Math.min(...all) && e.d < Math.max(...all); };      // an outline with one on either side of it
  const pts = (o) => bent(editable(lineOf(o))), shown = (o, d) => (isSolid(o) || !c.flip() ? d : c.T() - d);
  // the outline that is being edited becomes v
  function become(o, v, label) {
    const w = corners(v); if (face !== 'own') { const e = asEnd(o, w); return c.change(o, { outs: o.outs.map((x) => (x.id === face ? { ...x, ...e } : x)) }, label); }
    const q = asShape(w); if (q.sill < -0.01) return { say: 'That goes below the floor' }; if (q.width * CELL_IN < 1 || q.head - q.sill < 1) return { say: 'Too thin to be an opening' };
    return c.change(o, { s: r6(o.s + q.du / CELL_IN), width: r6(q.width), sill: r6(Math.max(0, q.sill)), head: r6(q.head), shape: q.shape }, label);
  }
  const sides = (o, set, label) => c.change(o, { outs: o.outs.map((e) => (e.id === face ? { ...e, ...set } : e)) }, label);
  const frame = (o, set, label) => c.change(o, { frame: { ...(o.frame || FRAME0()), ...set } }, label), bars = (o) => o.frame?.[bar.k].find((b) => b.id === bar.id), setBar = (o, set, label) => frame(o, { [bar.k]: o.frame[bar.k].map((b) => { if (b.id !== bar.id) return b; const q = { ...b, ...set }; for (const k in q) if (q[k] == null) delete q[k]; return q; }) }, label);

  // ---- drawing ----
  const px = (o, [u, z]) => [c.X(o.s + u / CELL_IN), c.Z(z)], trace = (o, v) => { facets(v, 0.05).forEach((p, i) => { const q = px(o, p); c.g[i ? 'lineTo' : 'moveTo'](...q); }); c.g.closePath(); };
  const knob = (key, [x, y], cur, k) => { const g = c.g; c.hits().push({ key, x0: x - 8, x1: x + 8, y0: y - 8, y1: y + 8, at: [x, y], cur }); g.fillStyle = k.on ? BLUE : '#fff'; g.strokeStyle = BLUE; g.lineWidth = 1.6; g.beginPath(); if (k.round) g.arc(x, y, 4, 0, 7); else g.rect(x - 4.5, y - 4.5, 9, 9); g.fill(); g.stroke(); };
  // every opening's frame and other outlines, whether picked or not
  // quiet: its outlines are drawn from the finished building instead (elevation.js)
  function under(o, form, quiet = false) {
    const g = c.g; if (o.frame && (o.fill || 'glass') === 'glass') { g.fillStyle = 'rgba(60,58,54,.8)'; for (const p of framed(o, doorIn(o))) if (p.kind !== 'pane') { const on = o.id === whose && bar && p.id.startsWith(`${bar.k.slice(0, -1)}:${bar.id}`); g.fillStyle = on ? BLUE : 'rgba(60,58,54,.8)'; g.beginPath(); for (const r of [p.outer, ...p.holes]) { r.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...px(o, q))); g.closePath(); } g.fill('evenodd'); } }
    if (quiet) return; g.lineWidth = 1; g.strokeStyle = '#55564f'; const met = form?.ok ? ridges(form) : null; for (const e of o.outs || []) { g.beginPath(); if (!met) trace(o, endOutline(o, e)); else for (const [p, q] of met.around(e.d)) { g.moveTo(...px(o, p)); g.lineTo(...px(o, q)); } g.stroke(); }
    if (met) { g.beginPath(); for (const [p, q] of met.lines) { g.moveTo(...px(o, p)); g.lineTo(...px(o, q)); } g.stroke(); }
  }
  // the picked one's handles. true: they stand in place of the usual ones
  function marks(o, dragging) {
    own(o); if (!o) return false; const g = c.g; if (face !== 'own' || edit) { g.strokeStyle = BLUE; g.lineWidth = 2; g.beginPath(); trace(o, lineOf(o)); g.stroke(); }
    if (o.frame && face === 'own' && !edit) { const W = widthIn(o), hz = (o.sill + o.head) / 2; for (const p of o.frame.posts) grab('posts', p, [W / 2 + p.u, ((p.z0 ?? o.sill) + (p.z1 ?? o.head)) / 2 || hz], 'ew-resize'); for (const p of o.frame.rails) grab('rails', p, [W / 2 + ((p.u0 ?? -W / 2) + (p.u1 ?? W / 2)) / 2 + W * 0.11, p.z], 'ns-resize'); }
    if (edit) { const v = pts(o); v.forEach((q, i) => { if (!dragging || at !== i) knob(`m:${i}`, px(o, middle(v, i)), 'move', { round: true }); }); v.forEach((q, i) => knob(`c:${i}`, px(o, q.p), 'move', { on: at === i })); return true; }
    const e = end(o); if (!e) return false; const b = box(o, e); knob('x:l', px(o, [b[0], (b[1] + b[3]) / 2]), 'ew-resize', {}); knob('x:r', px(o, [b[2], (b[1] + b[3]) / 2]), 'ew-resize', {}); knob('x:b', px(o, [(b[0] + b[2]) / 2, b[1]]), 'ns-resize', {}); knob('x:t', px(o, [(b[0] + b[2]) / 2, b[3]]), 'ns-resize', {}); return true;
    function grab(k, p, q, cur) { knob(`${k}:${p.id}`, px(o, q), cur, { round: true, on: bar?.id === p.id }); }
  }
  const box = (o, e) => [-e.l, (o.sill || 0) - e.b, widthIn(o) + e.r, o.head + e.t];
  function penMarks() { if (!pen) return; const g = c.g, q = pen.v.map((p) => [c.X(p[0]), c.Z(p[1])]); g.strokeStyle = BLUE; g.lineWidth = 2; g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); if (pen.to) g.lineTo(c.X(pen.to[0]), c.Z(pen.to[1])); g.stroke(); q.forEach((p, i) => { g.fillStyle = i ? '#fff' : BLUE; g.beginPath(); g.rect(p[0] - 4, p[1] - 4, 8, 8); g.fill(); g.stroke(); }); if (pen.to && q.length) { const a = pen.v[pen.v.length - 1], l = Math.hypot((pen.to[0] - a[0]) * CELL_IN, pen.to[1] - a[1]); g.fillStyle = BLUE; g.font = '11px Helvetica'; g.textAlign = 'left'; g.fillText(fmtIn(l), c.X(pen.to[0]) + 10, c.Z(pen.to[1]) - 8); } }

  // ---- the pointer ----
  // a place in inches along and up, to the inch, and in line with corners near it unless Alt is held
  function snap(u, z, free, list) { if (free) return [u, Math.max(0, z)]; const near = (7 / c.V().k) * CELL_IN, to = (v, all) => { const q = all.filter((x) => Math.abs(x - v) < near).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]; return q ?? Math.round(v); }; return [to(u, list.map((p) => p[0])), Math.max(0, to(z, [0, ...list.map((p) => p[1])]))]; }
  const penAt = (p, free) => { const [u, z] = snap(p.s * CELL_IN, p.z, free, pen.v.map((q) => [q[0] * CELL_IN, q[1]])); return [Math.max(0, Math.min(c.L(), u / CELL_IN)), Math.min(c.H(), z)]; };
  function closePen() { if (!pen) return; if (pen.v.length < 3) return c.toast('An outline needs three corners or more'); const v = pen.v.map(([s, z]) => ({ p: [s * CELL_IN, z] })), q = asShape(v); if (q.width * CELL_IN < 1 || q.head - q.sill < 1) return c.toast('That outline has no area'); if (c.made({ s: r6(q.du / CELL_IN), width: r6(q.width), sill: r6(q.sill), head: r6(q.head), shape: q.shape }) !== false) pen = null; c.refresh(); }
  function down(p, e) {
    if (pen) { const q = penAt(p, e.altKey), a = pen.v[0]; if (a && Math.hypot(c.X(a[0]) - p.x, c.Z(a[1]) - p.y) < 10 && pen.v.length > 2) closePen(); else if (!pen.v.length || Math.hypot(q[0] - pen.v[pen.v.length - 1][0], q[1] - pen.v[pen.v.length - 1][1]) > 1e-6) pen.v.push(q); c.paint(); return true; }
    return false;
  }
  function move(p, e) { if (!pen) return false; pen.to = penAt(p, e.altKey); c.paint(); return true; }
  const mine = (key) => /^(c|m|x|posts|rails):/.test(key);
  // picked up: what it is. drag(o0, key, p, free) gives the op for where it is now
  function pick(key) { const [k, id] = key.split(':'); if (k === 'c') at = +id; else if (k === 'm') at = +id; else if (k !== 'x') bar = { k, id }; }
  function drag(o, key, p, free) {
    const [k, id] = key.split(':'), u = (p.s - o.s) * CELL_IN, i = +id;
    if (k === 'c') { const v = pts(o), [a, z] = snap(u, p.z, free, v.filter((_, j) => j !== i).map((q) => q.p)); v[i].p = [Math.max(-o.s * CELL_IN, Math.min((c.L() - o.s) * CELL_IN, a)), Math.min(c.H(), z)]; return become(o, v, 'Moved a corner'); }
    if (k === 'm') { const v = pts(o), a = v[i], b = v[(i + 1) % v.length].p, x = b[0] - a.p[0], y = b[1] - a.p[1], l = Math.hypot(x, y) || 1; let h = ((u - (a.p[0] + b[0]) / 2) * y - (p.z - (a.p[1] + b[1]) / 2) * x) / l; if (!free) h = Math.abs(h) < (6 / c.V().k) * CELL_IN ? 0 : Math.abs(Math.abs(h) - l / 2) < (6 / c.V().k) * CELL_IN ? Math.sign(h) * l / 2 : Math.round(h); a.sag = h; return become(o, v, h ? 'Bent an edge' : 'Straightened an edge'); }
    const r = (v) => (free ? r6(v) : Math.round(v)); if (k === 'x') { const e = end(o); return sides(o, id === 'l' ? { l: r(-u) } : id === 'r' ? { r: r(u - widthIn(o)) } : id === 'b' ? { b: r((o.sill || 0) - p.z) } : { t: r(p.z - o.head) }, 'Moved an outline'); }
    const W = widthIn(o); return setBar(o, k === 'posts' ? { u: r(Math.max(-W / 2, Math.min(W / 2, u - W / 2))) } : { z: r(Math.max(o.sill || 0, Math.min(o.head, p.z))) }, k === 'posts' ? 'Moved a post' : 'Moved a rail');
  }

  // ---- buttons and exact sizes ----
  const f = (k, t, v, say = '') => `<label>${t}<input data-o="${k}" type="text" value="${v}" title="${say}"></label>`, b = (k, t, say = '', on = false) => `<button data-b="${k}" class="${on ? 'on' : ''}" title="${say}">${t}</button>`;
  function html(o) {
    own(o); if (pen) return `<span class="mut">Click corner after corner. Click the first one again, or Enter, to close it. Backspace takes the last one back. Esc stops. Alt: no rounding.</span>${b('close', 'Close it')}${b('stop', 'Stop')}`; if (!o) return '';
    const e = end(o), solid = isSolid(o), out = [`<span class="segs" role="group" aria-label="Which outline">${[{ id: 'own' }, ...(o.outs || [])].map((x, i) => b(`face:${x.id}`, x.id === 'own' ? (solid ? 'On the wall' : 'Opening') : `${solid ? 'Out' : 'At'} ${fmtIn(shown(o, x.d))}`, '', face === x.id)).join('')}</span>${b('more', '+ Outline', solid ? 'Another outline further out: the solid runs from one to the next' : 'Another outline at another depth: the cut runs from one to the next')}`];
    if (e) { const [l, r] = c.flip() ? ['r', 'l'] : ['l', 'r']; out.push(f('d', 'Depth', fmtIn(shown(o, e.d)), solid ? 'How far out from the wall' : 'From the face you look at'), f(l, 'Left', sgn(e[l]), 'How much further out than the opening. Minus: further in'), f(r, 'Right', sgn(e[r])), f('t', 'Higher', sgn(e.t)), f('b', 'Lower', sgn(e.b))); if (e.shape !== undefined) out.push(b('same', 'Same shape as the opening', 'Give up the outline of its own')); }
    else if (!solid) out.push(f('at', 'Glass at', fmtIn(shown(o, glassAt(o, c.T()))), `From the face you look at. The wall is ${fmtIn(c.T())} thick`)); else out.push(b('side', 'Other face', 'Stand it on the other face of the wall'), b('through', 'Openings cut it', 'The openings of this wall go through it too, and it follows them', !!o.through), b('round', 'Round the corner', 'What goes past the end of this wall goes on along the wall that joins there', !!o.round));
    if (o.outs?.length > 1) { if (!e) out.push(b('smooth', 'Smooth between', 'One continuous surface through all the outlines, instead of straight from each to the next', !!o.smooth)); else if (o.smooth && inner(o, e)) out.push(b('sharp', 'Sharp edge here', 'The smooth surface breaks at this outline', !!e.sharp)); }
    out.push(b('edit', 'Corners', 'Move, bend, add and remove its corners', edit)); if (e) out.push(b('less', 'Remove this outline'));
    if (edit && at != null) { const v = pts(o), q = v[at]; if (q) out.push(f('cx', 'Along', sgn(q.p[0]), 'From the opening’s start'), f('cz', 'Up', sgn(q.p[1]), 'Above the floor'), f('cs', 'Next edge bows', sgn(q.sag), 'How far the edge after this corner bows out. 0: straight'), b('cadd', '+ Corner', 'In the middle of the next edge'), b('cdel', 'Remove corner', 'Delete')); }
    if (!solid && o.fill !== 'none' && !e && !edit) { out.push('<i class="ev-sep"></i>'); if (!o.frame) out.push(b('frame', 'Frame', 'A frame round the glass, to divide with posts and rails')); else { out.push(f('edge', 'Frame', fmtIn(o.frame.edge)), f('bar', 'Bars', fmtIn(o.frame.bar)), f('depth', 'Deep', fmtIn(o.frame.depth)), b('post', '+ Post'), b('rail', '+ Rail')); const q = bar && bars(o);
      if (q) out.push(bar.k === 'posts' ? f('bu', 'Post from middle', sgn(c.flip() ? -q.u : q.u)) + f('b0', 'from', q.z0 == null ? '' : fmtIn(q.z0), 'Height it starts at. Empty: the bottom') + f('b1', 'to', q.z1 == null ? '' : fmtIn(q.z1), 'Height it stops at. Empty: the top') : f('bz', 'Rail at', fmtIn(q.z)) + f('b0', 'from', q.u0 == null ? '' : sgn(q.u0), 'From the middle. Empty: all the way') + f('b1', 'to', q.u1 == null ? '' : sgn(q.u1), 'From the middle. Empty: all the way'), b('bdel', bar.k === 'posts' ? 'Remove post' : 'Remove rail')); else bar = null; out.push(b('noframe', 'No frame')); } }
    return out.join('');
  }
  // the middle of the widest space between bars
  const gap = (list, a, z) => { const p = [a, ...list.filter((x) => x > a && x < z).sort((x, y) => x - y), z]; let m = 0; for (let i = 1; i < p.length; i++) if (p[i] - p[i - 1] > p[m + 1] - p[m]) m = i - 1; return Math.round((p[m] + p[m + 1]) / 2); };
  function press(k) {
    const o = c.cur(), [x, id] = k.split(':'); if (x === 'close') return closePen(); if (x === 'stop') { pen = null; return c.refresh(); } if (!o) return; const go = (op) => { const ok = c.keep(op); c.refresh(); return ok; };
    if (x === 'face') { face = id; at = null; bar = null; return c.refresh(); } if (x === 'edit') { edit = !edit; at = edit ? 0 : null; return c.refresh(); }
    if (x === 'more') { const T = c.T(), solid = isSolid(o), have = [solid ? 0 : glassAt(o, T), ...(o.outs || []).map((e) => e.d)], want = solid ? [Math.max(...have) + 12] : (c.flip() ? [T, 0] : [0, T]).concat(gap(have, 0, T)), d = want.find((q) => have.every((h) => Math.abs(h - q) > 0.5)); if (d == null) return c.toast('This wall is too thin for another outline'); const e = rid('e'), base = solid && o.outs?.length ? { ...o.outs[o.outs.length - 1] } : { l: 0, r: 0, b: 0, t: 0 }; if (c.keep(c.change(o, { outs: [...(o.outs || []), { ...base, id: e, d }] }, 'Added an outline'))) face = e; at = null; return c.refresh(); }
    if (x === 'less') { const rest = o.outs.filter((e) => e.id !== face); if (isSolid(o) && !rest.length) return c.toast('A solid needs its outer outline. Delete the solid instead'); if (go(c.change(o, { outs: rest.length ? rest : null }, 'Removed an outline'))) { face = 'own'; edit = false; } return c.refresh(); }
    if (x === 'same') { return go(c.change(o, { outs: o.outs.map((e) => { if (e.id !== face) return e; const q = { ...e }; delete q.shape; return q; }) }, 'Gave an outline the opening’s shape')); }
    if (x === 'through' || x === 'round') { if (!JOINS) return c.toast('Solids can’t be joined or cut in this browser'); return go(c.change(o, { [x]: o[x] ? null : true }, x === 'round' ? (o.round ? 'Stopped a solid at the corner' : 'Took a solid round the corner') : o.through ? 'Left a solid whole' : 'Cut a solid by its openings')); }
    if (x === 'smooth') return go(c.change(o, { smooth: o.smooth ? null : true }, o.smooth ? 'Straight between outlines' : 'Smooth between outlines'));
    if (x === 'sharp') return go(c.change(o, { outs: o.outs.map((e) => { if (e.id !== face) return e; const q = { ...e, sharp: true }; if (e.sharp) delete q.sharp; return q; }) }, 'Changed an edge between outlines'));
    if (x === 'side') return go(c.change(o, { side: -(o.side ?? 1) }, 'Moved a solid to the other face'));
    if (x === 'cadd') { const v = pts(o), m = middle(v, at); v.splice(at + 1, 0, { p: m, sag: v[at].sag / 4 }); v[at].sag /= 4; if (go(become(o, v, 'Added a corner'))) at++; return c.refresh(); } if (x === 'cdel') return lose(o);
    if (x === 'frame') return go(frame(o, {}, 'Put a frame in')); if (x === 'noframe') { bar = null; return go(c.change(o, { frame: null }, 'Took the frame out')); }
    if (x === 'post' || x === 'rail') { const W = widthIn(o), n = rid('b'), p = x === 'post' ? { id: n, u: gap(o.frame.posts.map((q) => q.u), -W / 2, W / 2) } : { id: n, z: gap(o.frame.rails.map((q) => q.z), o.sill || 0, o.head) }, list = `${x}s`; if (go(frame(o, { [list]: [...o.frame[list], p] }, `Added a ${x}`))) bar = { k: list, id: n }; return c.refresh(); }
    if (x === 'bdel') return lose(o);
  }
  // Delete: the picked corner or bar. false: there is none, so the opening itself is meant
  function lose(o) {
    if (edit && at != null) { const v = pts(o); if (v.length < 4) { c.toast('An outline needs three corners'); return true; } v.splice(at, 1); if (c.keep(become(o, v, 'Removed a corner'))) at = Math.min(at, v.length - 1); c.refresh(); return true; }
    if (bar && o.frame) { const k = bar; bar = null; c.keep(frame(o, { [k.k]: o.frame[k.k].filter((q) => q.id !== k.id) }, k.k === 'posts' ? 'Removed a post' : 'Removed a rail')); c.refresh(); return true; } return false;
  }
  function typed(k, t) {
    const o = c.cur(), v = read(t), T = c.T(); if (!o) return; const open = t.trim() === '' && /^b[01]$/.test(k); if (v == null && !open) return c.toast('Type a length, like 1\'6, 18" or 0.5m');
    const op = () => {
      if (k === 'd') { if (v < 0 || (!isSolid(o) && v > T + 1e-6)) return { say: `The wall is ${fmtIn(T)} thick` }; return sides(o, { d: r6(shown(o, v)) }, 'Typed a depth'); } if ('lrtb'.includes(k)) return sides(o, { [k]: r6(v) }, 'Typed an outline');
      if (k === 'at') { if (v < 0 || v > T + 1e-6) return { say: `The wall is ${fmtIn(T)} thick` }; return c.change(o, { deep: r6(shown(o, v)) }, 'Moved the glass'); }
      if (k[0] === 'c') { const q = pts(o); if (k === 'cx') q[at].p[0] = v; if (k === 'cz') q[at].p[1] = v; if (k === 'cs') q[at].sag = v; return become(o, q, 'Typed a corner'); }
      if (['edge', 'bar', 'depth'].includes(k)) { if (v < (k === 'edge' ? 0 : 0.25) || v > 24) return { say: 'Between a quarter inch and 2 ft' }; return frame(o, { [k]: r6(v) }, 'Typed a frame size'); }
      const P = bar.k === 'posts'; return setBar(o, k === 'bu' ? { u: r6(c.flip() ? -v : v) } : k === 'bz' ? { z: r6(v) } : { [`${P ? 'z' : 'u'}${k[1]}`]: open ? null : r6(v) }, P ? 'Typed a post' : 'Typed a rail');
    }; c.keep(op()); c.refresh();
  }
  function key(e) {
    const o = c.cur(); if (pen) { if (e.key === 'Escape') pen = null; else if (e.key === 'Enter') { closePen(); return true; } else if (e.key === 'Backspace' || e.key === 'Delete') pen.v.pop(); else return false; c.refresh(); return true; }
    if (!o) return false; if (e.key === 'Delete' || e.key === 'Backspace') return lose(o); if (e.key === 'Escape' && (edit || bar || face !== 'own')) { if (edit) { edit = false; at = null; } else { bar = null; face = 'own'; } c.refresh(); return true; } return false;
  }
  return { html, wire: (el) => { el.querySelectorAll('[data-b]').forEach((q) => (q.onclick = () => press(q.dataset.b))); el.querySelectorAll('[data-o]').forEach((i) => { i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = i.defaultValue; i.blur(); } }; i.onchange = () => typed(i.dataset.o, i.value); }); }, under, marks, penMarks, down, move, mine, pick, drag, key, start: () => { pen = { v: [], to: null }; }, get pen() { return !!pen; }, stop: () => { pen = null; } };
}
