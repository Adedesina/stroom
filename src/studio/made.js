// made.js: how a window opens and what stands round it, on one row of the Opening tray, in the plan and square on (joinery.js knows the parts).
// It changes what is picked, however many. With nothing picked it says how the next one is made.
import { h } from './dom.js';
import { tick } from './sound.js';
import { isSolid } from '../form.js';
import { svg, inches } from './trays.js';
import { fmtIn } from '../units.js';
import { RULES } from '../rules.js';
import { DOORS, WAYS, designOf, besideOf, DRAWN } from '../joinery.js';
import { typesOf, mine, keep, thumb } from './openlist.js';

const box = '<rect x="5" y="2" width="20" height="24"/>', ART = {
  fixed: box, casement: `${box}<path d="M24 3L6 14L24 25" stroke-width=".9" stroke-dasharray="2.500 2.500"/>`, pair: `${box}<path d="M15 2V26"/><path d="M14 4L6 14L14 24M16 4L24 14L16 24" stroke-width=".9" stroke-dasharray="2.500 2.500"/>`, hung: `${box}<path d="M5 14H25"/><path d="M15 23V18M13 20l2-2 2 2" stroke-width="1"/>`,
  slide: `${box}<path d="M15 2V26"/><path d="M7.500 14H12.500M10.500 12l2 2-2 2" stroke-width="1"/>`, awning: `${box}<path d="M6 25L15 3L24 25" stroke-width=".9" stroke-dasharray="2.500 2.500"/>`,
  panels: `${box}<path d="M9 6H21V13H9ZM9 16H21V22H9Z" stroke-width="1"/>`, six: `${box}<path d="M8.500 4.500H13.500V8H8.500ZM16.500 4.500H21.500V8H16.500ZM8.500 10.500H13.500V16H8.500ZM16.500 10.500H21.500V16H16.500ZM8.500 18.500H13.500V23.500H8.500ZM16.500 18.500H21.500V23.500H16.500Z" stroke-width="1"/>`, flush: `${box}<path d="M20.500 15H23" stroke-width="2"/>`, glass: `${box}<path d="M8.500 5.500H21.500V22H8.500Z" stroke-width="1"/><path d="M11 17L17 9M14 19L19 12" stroke-width=".9"/>`,
}, NAMES = { fixed: 'Fixed', casement: 'Casement', pair: 'Pair', hung: 'Double hung', slide: 'Sliding', awning: 'Awning', panels: 'Two panels', six: 'Six panels', flush: 'Flush', glass: 'Glass' };
const TIPS = { fixed: 'It does not open', casement: 'Hinged at one side', pair: 'Two that meet in the middle, each hinged at its side', hung: 'Two that slide up and down past each other', slide: 'One slides past the other', awning: 'Hinged at the top', panels: 'A leaf with two panels', six: 'A leaf with six panels', flush: 'A plain flat leaf', glass: 'Glass in a frame' };
const short = (v) => fmtIn(v).replace(/^0′-(?=\d)/, ''), sized = (t) => { const v = inches(t); return Number.isFinite(v) ? v : inches(`${t}"`); };
// a leaf's design as it is, small
const leafArt = (k) => { const D = designOf(k, 34, 78), P = ([a, b, c, d]) => `M${7 + a * 0.47} ${27 - b * 0.325}H${7 + c * 0.47}V${27 - d * 0.325}H${7 + a * 0.47}Z`; return `<path d="M7 1.6H23V27H7Z"/>${D.lines.map((r) => `<path d="${P(r)}" stroke-width=".8"/>`).join('')}${D.panes.map((r) => `<path d="${P(r)}" stroke-width=".8" fill="currentColor" fill-opacity=".18"/>`).join('')}`; };
const WAY = { swing: '<path d="M4 24H8M22 24H26" stroke-width="3"/><path d="M8 24V9"/><path d="M8 9C17 9 22 15 22 24" stroke-width=".9" stroke-dasharray="2.500 2.500"/>', slide: '<path d="M3 17H7M23 17H27" stroke-width="4"/><path d="M7 15.500H16M14 18.500H23"/>', pocket: '<path d="M2 14.500H15M2 19.500H15M25 17H28" /><path d="M4 17H19" stroke-width="2.200"/>', barn: '<path d="M2 19H13M24 19H28" stroke-width="4"/><path d="M3 14.500H14" stroke-width="2.200"/><path d="M14 14.500H25" stroke-width=".9" stroke-dasharray="2.500 2.500"/>', fold: '<path d="M3 21H7M23 21H27" stroke-width="4"/><path d="M7 21L10 9L13 21M13 21H23" stroke-width="1.400"/>' }, WAYTIP = { swing: 'Hinged at one side, a pair over 4 ft', slide: 'Two leaves, one past the other', pocket: `Slides into the wall beside it, on the hinge side. ${RULES.pocketRoom.text}`, barn: 'Slides along the face of the wall, on a rail, to the hinge side', fold: 'Each leaf folds in two, against the hinge side' };
// the sizes that can be typed: [what, which, before, after, least, most, tip]
const SIZES = [['lintel', 'h', 'high', 1, 36, ''], ['lintel', 'past', 'past each end', 0, 36, RULES.lintelRest.text], ['sill', 'h', 'high', 0.5, 18, ''], ['sill', 'out', 'out', 0, 18, RULES.sillOut.text], ['trim', 'w', 'wide', 0.5, 14, RULES.casing.text]];
const BARS = [[1, 1], [2, 1], [2, 2], [2, 3], [3, 2], [3, 3]], ROUND = [['lintel', 'Lintel', 'What is seen over it on the outside. The one that carries is under Structure'], ['sill', 'Sill', 'The sill outside'], ['trim', 'Trim', 'The boards round it, indoors']];

export class Made {
  constructor(tray) {
    this.T = tray; this.S = tray.S; const T = tray, set = (k) => T.tiles(k === 'w' ? 'How it opens' : 'The leaf', (k === 'w' ? ['fixed', 'casement', 'pair', 'hung', 'slide', 'awning'] : [...Object.keys(DOORS), 'glass']).map((n) => T.tile(n, NAMES[n] || DOORS[n], svg(k === 'w' || n === 'glass' ? ART[n] : leafArt(n), 30, 28), (v) => this.pick(v), { tip: TIPS[n] })), k === 'w' ? 'mk' : 'mk mk-many');
    this.w = set('w'); this.d = set('d'); this.bars = h('select', { class: 'mk-s', 'aria-label': 'Bars', onchange: (e) => this.put({ lights: e.target.value === '1,1' ? null : e.target.value.split(',').map(Number) }, 'Bars') }, ...BARS.map(([a, b]) => h('option', { value: `${a},${b}` }, a * b === 1 ? 'No bars' : `${a} × ${b}`)), h('option', { value: '', hidden: true }, '–'));
    this.on = Object.fromEntries(ROUND.map(([k, t, tip]) => [k, h('button', { class: 'tx', 'aria-pressed': 'true', 'data-tip': tip, 'data-made': k, onclick: () => { tick(); this.put({ [k]: this.on[k].getAttribute('aria-pressed') === 'true' ? false : null }, t); } }, t)]));
    this.way = T.tiles('How it opens', Object.keys(WAYS).map((n) => T.tile(`to-${n}`, WAYS[n], svg(WAY[n], 30, 28), () => this.put({ opens: n === 'swing' ? null : n }, WAYS[n]), { tip: WAYTIP[n] })), 'mk');
    const typed = (id, tip, f) => h('input', { class: 'sz', 'data-size': id, 'aria-label': tip || id, 'data-tip': tip || null, spellcheck: 'false', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const v = sized(e.target.value); if (!Number.isFinite(v)) { this.S.toast('Type a size like 6 or 2 1/4'); return this.sync(); } f(v); } });
    this.size = SIZES.map(([k, d, say, lo, hi, tip]) => { const i = typed(`${k}-${d}`, tip, (v) => { if (v < lo || v > hi) { this.S.toast(`Between ${lo ? short(lo) : 0} and ${fmtIn(hi)}`); return this.sync(); } this.put({ [k]: { [d]: v } }, `${k[0].toUpperCase()}${k.slice(1)} ${fmtIn(v)} ${say}`); }); return { k, d, i, el: h('label', {}, i, say) }; });
    this.sides = [['0', 'Glass left', 0], ['1', 'right', 1], ['over', 'over it', 2]].map(([id, t, n]) => { const i = typed(`side-${id}`, n < 2 ? RULES.sideGlass.text : 'Glass over the door, up to the head of the whole', (v) => this.beside(n, v)); return { n, i, el: h('label', {}, t, i) }; });
    const of = (k) => h('span', { class: 'mk-g' }, this.on[k], ...this.size.filter((q) => q.k === k).map((q) => q.el)); this.G = { lintel: of('lintel'), sill: of('sill'), trim: of('trim') }; this.S3 = h('span', { class: 'mk-g', id: 'sGlassRound' }, ...this.sides.map((q) => q.el));
    this.typesEl = h('div', { class: 'ty', role: 'group', 'aria-label': 'Types' }); this.list = h('button', { class: 'tx', id: 'sOpenList', 'data-tip': 'Every window and door by room. Tick some and change them together', onclick: () => { tick(); this.T.s.openings(); } }, 'List by room'); this.save = h('button', { class: 'tx', id: 'sTypeSave', 'data-tip': 'Keep this size and make, for every drawing in this browser', onclick: () => { tick(); this.saveType(); } }, 'Save as a type');
    this.every = h('button', { class: 'tx go-all', id: 'sMadeAll', onclick: () => { tick(); this.all(); } }); this.el = h('div', { class: 'made', role: 'group', 'aria-label': 'What it is made of' }, h('div', { class: 'ty-r' }, this.typesEl, h('span', { class: 'ty-a' }, this.save, this.list)), this.w, this.way, this.d, this.bars, h('div', { class: 'mk-l' }, this.G.lintel, this.G.sill, this.G.trim, this.S3, this.every));
  }
  // what it changes: { door, L: the ones picked } or none
  get what() {
    const S = this.S, s = S.now, ids = S.ids(), W = ids.map((id) => s.wins[id]).filter((o) => o && o.fill !== 'none' && !isSolid(o)), D = ids.map((id) => s.doors[id]).filter((d) => d && !d.up); if (ids.length) return D.length && !W.length ? { door: true, L: D } : W.length ? { door: false, L: W } : null;
    const k = this.T.E ? 'window' : S.ui.setIn; return k === 'window' || k === 'door' ? { door: k === 'door', L: [] } : null;
  }
  next(door) { const N = (this.S.ui.madeNext ||= { door: {}, window: { opens: 'hung' } }); return door ? N.door : N.window; }
  pick(v) { const q = this.what; if (!q) return; if (!q.door) return this.put({ opens: v }, NAMES[v]); this.put({ style: v === 'glass' || v === 'panels' ? null : v }, NAMES[v], { glass: v === 'glass' }); }
  put(set, say, more = null, L = this.what?.L) {
    const q = this.what, S = this.S; if (!q) return; const mixed = (was) => { const m = { ...(was || {}), ...set }; for (const k of ['lintel', 'sill', 'trim']) if (set[k] && typeof set[k] === 'object') m[k] = { ...(was?.[k] || {}), ...set[k] }; for (const k of Object.keys(m)) if (m[k] == null) delete m[k]; return Object.keys(m).length ? m : null; };
    if (!L.length) { const N = this.next(q.door), m = mixed(N) || {}; for (const k of Object.keys(N)) delete N[k]; Object.assign(N, m); if (more) S.ui.madeGlass = more.glass; return this.sync(); }
    const free = L.filter((o) => !o.lock), rows = new Set(), ops = []; for (const o of free) { if (o.row && !this.T.E?.only) { if (!rows.has(o.row)) { rows.add(o.row); ops.push({ t: 'setRow', id: o.row, set: { make: mixed(o.make) } }); } } else ops.push({ t: q.door ? 'setDoor' : 'setWin', id: o.id, set: { make: mixed(o.make), ...(more || {}) } }); }
    if (!ops.length) return S.toast(L.length > 1 ? 'They are locked' : 'It is locked'); S.commit(ops.length > 1 ? { t: 'batch', ops, label: `${say}, ${free.length} ${q.door ? 'doors' : 'windows'}` } : { ...ops[0], label: say }); if (free.length < L.length) S.toast(`${L.length - free.length} locked, and left as ${L.length - free.length > 1 ? 'they were' : 'it was'}`); this.T.sync();
  }
  like(q) { const s = this.S.now; return Object.values(q.door ? s.doors : s.wins).filter((o) => !o.up && o.fill !== 'none' && !isSolid(o) && !o.hide); }
  // the same for every window, or every door, of this level: only how it is made, never its size
  all() { const q = this.what; if (!q?.L.length) return; const m = q.L[0].make || {}, L = this.like(q), set = Object.fromEntries(['opens', 'lights', 'sill', 'lintel', 'trim', 'style'].concat(q.door ? [] : ['hand']).map((k) => [k, m[k] ?? null])); this.put(set, 'All alike', q.door ? { glass: !!q.L[0].glass } : null, L); }
  // glass beside the leaf, or over it: the whole grows by it and the leaf stays as it is, where it is
  beside(n, v) {
    const q = this.what; if (!q) return; if (v && (v < 4 || v > 60)) { this.S.toast('Between 4 in and 5 ft, or 0 for none'); return this.sync(); } const S = this.S, make = (was) => { const m = structuredClone(was || {}); if (n === 2) m.over = v; else { m.sides = [...(m.sides || [0, 0])]; m.sides[n] = v; if (!m.sides[0] && !m.sides[1]) delete m.sides; } if (!m.over) delete m.over; return Object.keys(m).length ? m : null; };
    if (!q.L.length) { const N = this.next(true), by = v - besideOf({ make: N })[n], m = make(N) || {}, O = this.T.next?.door; for (const k of Object.keys(N)) delete N[k]; Object.assign(N, m); if (O) { if (n === 2) O.head += by; else O.width += by; } this.T.sync(); return; }
    for (const o of q.L) { const by = v - besideOf(o)[n]; S.sizeAll([o.id], n === 2 ? { head: (o.head ?? 80) + by } : { width: o.width * 6 + by, shift: ((n ? 1 : -1) * by) / 2 }, { make: make(o.make) }, v ? `Glass ${n === 2 ? 'over' : 'beside'} the door` : 'No glass there'); } this.T.sync();
  }
  // ---- types: a size and how it is made, kept to use again ----
  saveType() {
    const q = this.what; if (!q) return; const o = q.L[0], N = this.next(q.door), O = this.T.next?.[q.door ? 'door' : 'window'], t = o ? { width: o.width * 6, sill: q.door ? 0 : o.sill, head: o.head ?? 80, make: o.make, glass: o.glass, shape: o.shape?.k === 'arch' ? o.shape : null } : { width: O.width, sill: q.door ? 0 : O.sill, head: O.head, make: N, glass: q.door && this.S.ui.madeGlass, shape: q.door ? null : this.S.ui.madeShape };
    const L = mine(), n = L.filter((x) => !!x.door === q.door).length + 1, id = `m${Date.now().toString(36)}`; keep([{ id, mine: true, name: `My ${q.door ? 'door' : 'window'} ${n}`, ...(q.door ? { door: true } : {}), width: t.width, sill: t.sill, head: t.head, ...(t.make && Object.keys(t.make).length ? { make: structuredClone(t.make) } : {}), ...(t.glass ? { glass: true } : {}), ...(t.shape ? { shape: { ...t.shape } } : {}) }, ...L]); this.tyKey = ''; this.sync(); this.typesEl.scrollLeft = 0; this.S.toast('Kept. Double-click its name to change it');
  }
  wear(t) {
    const q = this.what, S = this.S; if (!q) return; const make = t.make ? structuredClone(t.make) : null;
    if (!q.L.length) { const N = this.next(q.door), O = this.T.next?.[q.door ? 'door' : 'window']; for (const k of Object.keys(N)) delete N[k]; Object.assign(N, make || {}); if (q.door) S.ui.madeGlass = !!t.glass; else S.ui.madeShape = t.shape ? { ...t.shape } : null; if (O) Object.assign(O, { width: t.width, head: t.head, ...(q.door ? {} : { sill: t.sill }) }); S.ui.madeType = t.id; S.hand(); return this.T.sync(); }
    S.sizeAll(q.L.map((o) => o.id), { width: t.width, head: t.head, ...(q.door ? {} : { sill: t.sill }) }, q.door ? { make, glass: !!t.glass } : { make, shape: t.shape ? { ...t.shape } : null }, `${t.name}${q.L.length > 1 ? `, ${q.L.length} of them` : ''}`); this.T.sync();
  }
  rename(t, b) { const i = h('input', { class: 'ty-n', value: t.name, maxlength: 40, 'aria-label': 'Name of this type', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }, onblur: () => { keep(mine().map((x) => (x.id === t.id ? { ...x, name: i.value.trim() || x.name } : x))); this.tyKey = ''; this.sync(); } }); b.replaceWith(i); i.focus(); i.select(); }
  drawTypes(door) {
    const k = `${door}|${mine().map((t) => t.id + t.name).join()}`; if (this.tyKey === k) return; this.tyKey = k;
    this.typesEl.replaceChildren(...typesOf(door).map((t) => { const name = h('span', {}, t.name), b = h('button', { class: `ty-b${t.mine ? ' own' : ''}`, 'data-type': t.id, 'data-tip': `${t.name}, ${fmtIn(t.width)} × ${fmtIn(t.head - t.sill)}`, onclick: () => { tick(); this.wear(t); } }, h('i', { html: thumb(t) }), name); if (!t.mine) return b; b.addEventListener('dblclick', () => this.rename(t, name)); return h('span', { class: 'ty-o' }, b, h('button', { class: 'ty-x', 'aria-label': `Forget ${t.name}`, 'data-tip': 'Forget this type', onclick: () => { keep(mine().filter((x) => x.id !== t.id)); this.tyKey = ''; this.sync(); } }, '×')); }));
  }
  sync() {
    const q = this.what; this.el.hidden = !q; if (!q) return; this.drawTypes(q.door); const N = this.next(q.door), same = (f) => { const L = q.L.length ? q.L.map((o) => f(o.make || {}, o)) : [f(N, { glass: this.S.ui.madeGlass })]; return L.every((v) => v === L[0]) ? L[0] : ''; };
    this.w.hidden = this.bars.hidden = q.door; this.d.hidden = this.way.hidden = this.S3.hidden = !q.door; this.way.pick(same((m) => `to-${m.opens || 'swing'}`)); this.list.hidden = !!this.T.E; const show = (i, v) => { if (document.activeElement !== i) { i.value = v === '' ? '' : v ? short(v) : '0'; i.placeholder = v === '' ? 'mixed' : ''; } };
    for (const z of this.size) { const v = same((m) => (m[z.k] === false ? null : m[z.k]?.[z.d] ?? DRAWN[z.k][z.d])); z.el.hidden = v === null; if (v !== null) show(z.i, v); } for (const z of this.sides) show(z.i, same((m) => besideOf({ make: m })[z.n])); this.w.pick(same((m) => m.opens || 'fixed')); this.d.pick(same((m, o) => (o.glass ? 'glass' : m.style || 'panels'))); this.bars.value = same((m) => `${m.lights || '1,1'}`); this.G.sill.hidden = q.door;
    for (const [k, b] of Object.entries(this.on)) { const v = same((m) => m[k] !== false); b.setAttribute('aria-pressed', v === '' ? 'mixed' : `${v}`); } const n = q.L.length ? this.like(q).length : 0, all = n > q.L.length; this.every.hidden = !all; if (all) this.every.textContent = `Do this to all ${n} ${q.door ? 'doors' : 'windows'}`;
  }
}
