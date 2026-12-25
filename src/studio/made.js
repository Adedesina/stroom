// made.js: how a window opens and what stands round it, on one row of the Opening tray, in the plan and square on (joinery.js knows the parts).
// It changes what is picked, however many. With nothing picked it says how the next one is made.
import { h } from './dom.js';
import { tick } from './sound.js';
import { isSolid } from '../form.js';
import { svg } from './trays.js';

const box = '<rect x="5" y="2" width="20" height="24"/>', ART = {
  fixed: box, casement: `${box}<path d="M24 3L6 14L24 25" stroke-width=".9" stroke-dasharray="2.500 2.500"/>`, pair: `${box}<path d="M15 2V26"/><path d="M14 4L6 14L14 24M16 4L24 14L16 24" stroke-width=".9" stroke-dasharray="2.500 2.500"/>`, hung: `${box}<path d="M5 14H25"/><path d="M15 23V18M13 20l2-2 2 2" stroke-width="1"/>`,
  slide: `${box}<path d="M15 2V26"/><path d="M7.500 14H12.500M10.500 12l2 2-2 2" stroke-width="1"/>`, awning: `${box}<path d="M6 25L15 3L24 25" stroke-width=".9" stroke-dasharray="2.500 2.500"/>`,
  panels: `${box}<path d="M9 6H21V13H9ZM9 16H21V22H9Z" stroke-width="1"/>`, six: `${box}<path d="M8.500 4.500H13.500V8H8.500ZM16.500 4.500H21.500V8H16.500ZM8.500 10.500H13.500V16H8.500ZM16.500 10.500H21.500V16H16.500ZM8.500 18.500H13.500V23.500H8.500ZM16.500 18.500H21.500V23.500H16.500Z" stroke-width="1"/>`, flush: `${box}<path d="M20.500 15H23" stroke-width="2"/>`, glass: `${box}<path d="M8.500 5.500H21.500V22H8.500Z" stroke-width="1"/><path d="M11 17L17 9M14 19L19 12" stroke-width=".9"/>`,
}, NAMES = { fixed: 'Fixed', casement: 'Casement', pair: 'Pair', hung: 'Double hung', slide: 'Sliding', awning: 'Awning', panels: 'Two panels', six: 'Six panels', flush: 'Flush', glass: 'Glass' };
const TIPS = { fixed: 'It does not open', casement: 'Hinged at one side', pair: 'Two that meet in the middle, each hinged at its side', hung: 'Two that slide up and down past each other', slide: 'One slides past the other', awning: 'Hinged at the top', panels: 'A leaf with two panels', six: 'A leaf with six panels', flush: 'A plain flat leaf', glass: 'Glass in a frame' };
const BARS = [[1, 1], [2, 1], [2, 2], [2, 3], [3, 2], [3, 3]], ROUND = [['lintel', 'Lintel', 'What is seen over it on the outside. The one that carries is under Structure'], ['sill', 'Sill', 'The sill outside'], ['trim', 'Trim', 'The boards round it, indoors']];

export class Made {
  constructor(tray) {
    this.T = tray; this.S = tray.S; const T = tray, set = (k) => T.tiles(k === 'w' ? 'How it opens' : 'The leaf', (k === 'w' ? ['fixed', 'casement', 'pair', 'hung', 'slide', 'awning'] : ['panels', 'six', 'flush', 'glass']).map((n) => T.tile(n, NAMES[n], svg(ART[n], 30, 28), (v) => this.pick(v), { tip: TIPS[n] })), 'mk');
    this.w = set('w'); this.d = set('d'); this.bars = h('select', { class: 'mk-s', 'aria-label': 'Bars', onchange: (e) => this.put({ lights: e.target.value === '1,1' ? null : e.target.value.split(',').map(Number) }, 'Bars') }, ...BARS.map(([a, b]) => h('option', { value: `${a},${b}` }, a * b === 1 ? 'No bars' : `${a} × ${b}`)), h('option', { value: '', hidden: true }, '–'));
    this.on = Object.fromEntries(ROUND.map(([k, t, tip]) => [k, h('button', { class: 'tx', 'aria-pressed': 'true', 'data-tip': tip, 'data-made': k, onclick: () => { tick(); this.put({ [k]: this.on[k].getAttribute('aria-pressed') === 'true' ? false : null }, t); } }, t)]));
    this.every = h('button', { class: 'tx go-all', id: 'sMadeAll', onclick: () => { tick(); this.all(); } }); this.el = h('div', { class: 'made', role: 'group', 'aria-label': 'What it is made of' }, this.w, this.d, this.bars, h('span', { class: 'wds' }, ...Object.values(this.on)), this.every);
  }
  // what it changes: { door, L: the ones picked } or none
  get what() {
    const S = this.S, s = S.now, ids = S.ids(), W = ids.map((id) => s.wins[id]).filter((o) => o && o.fill !== 'none' && !isSolid(o)), D = ids.map((id) => s.doors[id]).filter((d) => d && !d.up); if (ids.length) return D.length && !W.length ? { door: true, L: D } : W.length ? { door: false, L: W } : null;
    const k = this.T.E ? 'window' : S.ui.setIn; return k === 'window' || k === 'door' ? { door: k === 'door', L: [] } : null;
  }
  next(door) { const N = (this.S.ui.madeNext ||= { door: {}, window: { opens: 'hung' } }); return door ? N.door : N.window; }
  pick(v) { const q = this.what; if (!q) return; if (!q.door) return this.put({ opens: v }, NAMES[v]); this.put({ style: v === 'glass' || v === 'panels' ? null : v }, NAMES[v], { glass: v === 'glass' }); }
  put(set, say, more = null, L = this.what?.L) {
    const q = this.what, S = this.S; if (!q) return; const mixed = (was) => { const m = { ...(was || {}), ...set }; for (const k of Object.keys(m)) if (m[k] == null) delete m[k]; return Object.keys(m).length ? m : null; };
    if (!L.length) { const N = this.next(q.door), m = mixed(N) || {}; for (const k of Object.keys(N)) delete N[k]; Object.assign(N, m); if (more) S.ui.madeGlass = more.glass; return this.sync(); }
    const free = L.filter((o) => !o.lock), rows = new Set(), ops = []; for (const o of free) { if (o.row && !this.T.E?.only) { if (!rows.has(o.row)) { rows.add(o.row); ops.push({ t: 'setRow', id: o.row, set: { make: mixed(o.make) } }); } } else ops.push({ t: q.door ? 'setDoor' : 'setWin', id: o.id, set: { make: mixed(o.make), ...(more || {}) } }); }
    if (!ops.length) return S.toast(L.length > 1 ? 'They are locked' : 'It is locked'); S.commit(ops.length > 1 ? { t: 'batch', ops, label: `${say}, ${free.length} ${q.door ? 'doors' : 'windows'}` } : { ...ops[0], label: say }); if (free.length < L.length) S.toast(`${L.length - free.length} locked, and left as ${L.length - free.length > 1 ? 'they were' : 'it was'}`); this.T.sync();
  }
  like(q) { const s = this.S.now; return Object.values(q.door ? s.doors : s.wins).filter((o) => !o.up && o.fill !== 'none' && !isSolid(o) && !o.hide); }
  // the same for every window, or every door, of this level: only how it is made, never its size
  all() { const q = this.what; if (!q?.L.length) return; const m = q.L[0].make || {}, L = this.like(q), set = Object.fromEntries(['opens', 'lights', 'sill', 'lintel', 'trim', 'style'].map((k) => [k, m[k] ?? null])); this.put(set, 'All alike', q.door ? { glass: !!q.L[0].glass } : null, L); }
  sync() {
    const q = this.what; this.el.hidden = !q; if (!q) return; const N = this.next(q.door), same = (f) => { const L = q.L.length ? q.L.map((o) => f(o.make || {}, o)) : [f(N, { glass: this.S.ui.madeGlass })]; return L.every((v) => v === L[0]) ? L[0] : ''; };
    this.w.hidden = this.bars.hidden = q.door; this.d.hidden = !q.door; this.w.pick(same((m) => m.opens || 'fixed')); this.d.pick(same((m, o) => (o.glass ? 'glass' : m.style || 'panels'))); this.bars.value = same((m) => `${m.lights || '1,1'}`); this.on.sill.hidden = q.door;
    for (const [k, b] of Object.entries(this.on)) { const v = same((m) => m[k] !== false); b.setAttribute('aria-pressed', v === '' ? 'mixed' : `${v}`); } const n = q.L.length ? this.like(q).length : 0, all = n > q.L.length; this.every.hidden = !all; if (all) this.every.textContent = `Do this to all ${n} ${q.door ? 'doors' : 'windows'}`;
  }
}
