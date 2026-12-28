// materials.js: the plan's own named finishes (2026-12-25). "Oak" or "Kitchen green" is set once for the whole building, put on walls, doors, closets, worktops and roofs, and
// changed in one place.
//   project.materials = { id: { name, color: '#rrggbb', gone? } }
// Like a level's height (levels.js) they belong to the building, not to one floor's drawing, and like it they change only through a step of the open level,
//   { t: 'setMat', set: { id: { field: value or null } }, was: { the same fields as they were } }, alone or inside a batch: 'was' is what undo puts back.
// A thing that is painted says its colour in one string: '#c9a77c' is a plain colour, 'mab12#c9a77c' is the material mab12, with the colour it had when it was put on. The colour is
// looked up when the thing is drawn, so nothing has to be drawn or checked again when a material changes, and a piece copied into another plan, where nobody knows the material, keeps a colour.
const HUE = /^([a-z0-9_-]*)(#[0-9a-f]{6})$/i, HEX = /^#[0-9a-f]{6}$/i;
export const NAME_MAX = 40, NEW_COLOR = '#c9a77c';
// a few to begin with: names of our own for plain colours, no product and no maker
export const FIRST = [['Oak', '#c9a77c'], ['Walnut', '#7a563c'], ['Kitchen green', '#8fa58b'], ['Stone', '#d8d4cb'], ['Slate', '#5b6166']];

let wearing = {};      // the materials of the plan that is open: set whenever it is worked out again, and while a colour is being tried
export const wear = (M) => { wearing = M && typeof M === 'object' ? M : {}; };

export const isHue = (v) => typeof v === 'string' && HUE.test(v);
export const matOf = (v) => (isHue(v) && HUE.exec(v)[1]) || null;      // the id of the material, null for a plain colour
/** The colour to draw: '#rrggbb'. */
export const hue = (v, M = wearing) => { const q = HUE.exec(v || ''); if (!q) return '#8f9698'; const c = q[1] && M[q[1]]?.color; return HEX.test(c || '') ? c : q[2]; };
export const put = (id, M = wearing) => `${id}${hue(M[id]?.color, {})}`;      // what a thing says when it is given this material
export const nameOf = (v, M = wearing) => { const m = M[matOf(v)]; return m && !m.gone && m.name ? m.name : null; };
/** The ones to choose from, by name. One that was taken off the list is still known, for what still wears it. */
export const list = (M = wearing) => Object.entries(M).filter(([id, m]) => /^[a-z0-9_-]+$/i.test(id) && m && !m.gone && m.name && HEX.test(m.color || '')).map(([id, m]) => ({ id, name: String(m.name), color: m.color })).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }));
export const taken = (name, M = wearing, but = null) => list(M).some((m) => m.id !== but && m.name.toLowerCase() === String(name).trim().toLowerCase());
export const freeName = (base, M = wearing) => { if (!taken(base, M)) return base; let n = 2; while (taken(`${base} ${n}`, M)) n++; return `${base} ${n}`; };

// ---------- steps ----------
/** The step that gives a material these fields; null when they are what it has. */
export function matStep(M, id, set, label) {
  const m = M?.[id] || {}, to = {}, was = {}; for (const [k, v] of Object.entries(set)) if ((m[k] ?? null) !== (v ?? null)) { to[k] = v ?? null; was[k] = m[k] ?? null; }
  return Object.keys(to).length ? { t: 'setMat', set: { [id]: to }, was: { [id]: was }, label } : null;
}
/** Every step about materials inside a step. */
export const matSteps = (op) => (op?.t === 'setMat' ? [op] : op?.t === 'batch' ? (op.ops || []).flatMap(matSteps) : []);
const theirs = (op) => op.t === 'setMat' || op.t === 'setPiece' || (op.t === 'batch' && (op.ops || []).some(theirs));      // of the building: its materials, and the pieces kept with it (wallpiece.js)
/** The same step without them, for a copy of a floor: undoing on the copy must not change what is the building's. null: nothing is left of it. */
export function bare(op) {
  if (!theirs(op)) return op; if (op.t !== 'batch') return null; const ops = op.ops.map(bare).filter(Boolean); return ops.length ? { ...op, ops } : null;
}
// From what a step says (undo: was, redo: set). A value somebody changed since, from another level, is left as it is; the answer is how many.
export function putMats(p, to, from) {
  let kept = 0; const M = (p.materials ||= {});
  for (const [id, v] of Object.entries(to || {})) { const m = (M[id] ||= {}); for (const [k, x] of Object.entries(v)) if ((m[k] ?? null) !== (from?.[id]?.[k] ?? null)) kept++; else if (x == null) delete m[k]; else m[k] = x; if (!Object.keys(m).length) delete M[id]; }
  return kept;
}

// ---------- what wears it ----------
const WHERE = { walls: ['color', 'trim', 'inside'], doors: ['color'], cases: ['color', 'top'], shapes: ['color', 'trim'], roofs: ['color', 'trim'], wins: ['color'], columns: ['color'], beams: ['color'] };      // roofs: those of the first kind, still in drawings made with it
/** The things of one floor that wear a material: { walls: [ids], doors, cases, shapes, roofs, wins, columns, beams }. */
export const wornBy = (s, id) => Object.fromEntries(Object.entries(WHERE).map(([k, F]) => [k, Object.values(s[k] || {}).filter((x) => F.some((f) => matOf(x.look?.[f]) === id) || matOf(x.glass?.paint) === id).map((x) => x.id)]));
const WORD = { walls: ['wall', 'walls'], doors: ['door', 'doors'], cases: ['closet or cabinet', 'closets and cabinets'], shapes: ['roof or shape', 'roofs and shapes'], roofs: ['roof', 'roofs'], wins: ['panel on a wall', 'panels on walls'], columns: ['column', 'columns'], beams: ['beam', 'beams'] };
export const countText = (n) => { const L = Object.entries(WORD).filter(([k]) => n[k]).map(([k, w]) => `${n[k]} ${w[n[k] > 1 ? 1 : 0]}`); return L.length ? L.join(', ') : 'nothing wears it yet'; };

/** Where a material can go on what is picked: [{ k, t, n, ops(value) }], one for each place, so that it is said before it is done. outside: the walls with a face outdoors. */
export function places(s, ids, outside, plain, hasTop = () => true, roof = {}) {
  const W = ids.map((i) => s.walls[i]).filter((w) => w && ['wall', undefined].includes(w.kind) && !w.lock), D = ids.map((i) => s.doors[i]).filter((d) => d && !d.lock), C = ids.map((i) => s.cases?.[i]).filter((c) => c && !c.lock), H = ids.map((i) => s.shapes?.[i]).filter((r) => r && !r.lock && !r.cut && r.mat !== 'glass'), R = H.filter((r) => r.slope), P = H.filter((r) => !r.slope), O = W.filter((w) => outside.includes(w.id)), T = C.filter(hasTop), G = ids.map((i) => s.walls[i]).filter((w) => w && ['glass', 'curtain'].includes(w.kind) && !w.lock), M = ids.map((i) => s.columns?.[i] || s.beams?.[i]).filter((m) => m && !m.lock), n = (L, one, many) => (L.length > 1 ? `${L.length} ${many}` : one), out = [];
  const add = (k, L, t, f) => L.length && out.push({ k, n: L.length, t, ops: (v) => L.map((x) => f(x, v)) });
  add('inside', W, O.length ? n(W, 'the inside of the wall', 'walls, inside') : n(W, 'the wall, both sides', 'walls, both sides'), (w, v) => ({ t: 'editWall', id: w.id, set: { look: { ...(w.look || {}), inside: v } }, carry: false }));
  add('outside', O, n(O, 'the outside of the wall', 'walls, outside'), (w, v) => ({ t: 'editWall', id: w.id, set: { look: { ...(isHue(w.look?.color) ? {} : { ...plain, face: 'plain', course: 0 }), ...(w.look || {}), color: v } }, carry: false }));
  add('doors', D, n(D, 'the door', 'doors'), (d, v) => ({ t: 'setDoor', id: d.id, set: { look: { ...(d.look || {}), color: v } } }));
  add('cases', C, n(C, 'the fronts', 'closets and cabinets'), (c, v) => ({ t: 'setCase', id: c.id, set: { look: { ...(c.look || {}), color: v } } }));
  add('tops', T, n(T, 'the worktop', 'worktops'), (c, v) => ({ t: 'setCase', id: c.id, set: { look: { ...(c.look || {}), top: v } } }));
  add('roofs', R, n(R, 'the roof', 'roofs'), (r, v) => ({ t: 'setShape', id: r.id, set: { look: { ...(r.look || {}), color: v } } }));
  const F = ids.map((i) => s.roofs?.[i]).filter((r) => r && !r.lock); if (!R.length) add('roofs', F, n(F, 'the roof', 'roofs'), (r, v) => ({ t: 'setRoof', id: r.id, set: { look: { ...(r.look || {}), color: v } } }));
  add('edges', R, n(R, 'the edges of the roof', 'roofs, their edges'), (r, v) => ({ t: 'setShape', id: r.id, set: { look: { ...roof, ...(r.look || {}), trim: v } } }));
  add('shapes', P, n(P, 'the shape', 'shapes'), (r, v) => ({ t: 'setShape', id: r.id, set: { look: { ...(r.look || {}), color: v } } }));
  add('panels', ids.map((i) => s.wins?.[i]).filter((o) => o?.fill === 'solid' && !o.lock), 'the panel on the wall', (o, v) => ({ t: 'setWin', id: o.id, set: { look: { ...(o.look || {}), color: v } } }));
  add('glass', G, n(G, 'the frames of the glass', 'walls of glass, their frames'), (w, v) => ({ t: 'editWall', id: w.id, set: { glass: { ...(w.glass || {}), paint: v } }, carry: false }));
  add('frame', M, n(M, `the ${M[0]?.at ? 'column' : 'beam'}`, 'columns and beams'), (m, v) => ({ t: 'setMember', id: m.id, set: { look: { color: v } } }));
  return out;
}
