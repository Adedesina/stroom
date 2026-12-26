// shapetray.js: the Shape tray. On the left how an outline is drawn, then what is made of it, then its numbers, a page at a time, and what else can be done with it. All the
// thinking is in shapetool.js; this shows it, and hands on what is turned and pressed.
import { h } from './dom.js';
import { Tray, svg } from './trays.js';
import { KINDS } from '../shapes.js';
import { numbersOf, sideNumbers, waveNumbers, repeatNumbers, copyWaves, ownNumbers, UNITS, degreesOf } from '../shapetool.js';
export const DRAW = { rect: '<rect x="7" y="7" width="26" height="16"/>', poly: '<path d="M8 23L5 11L20 5L35 13L29 24Z"/>', circle: '<circle cx="20" cy="15" r="10"/>', curve: '<path d="M8 16C5 6 16 3 21 8S36 6 34 16S24 26 18 22S10 24 8 16Z"/>' }, NAMES = { rect: 'Rectangle', poly: 'Polygon', circle: 'Circle', curve: 'Curve' };
const MAKE = {
  extrude: ['Extrude', '<path d="M8 30L20 35L32 30L20 25Z"/><path d="M8 30V17L20 12L32 17V30M8 17L20 22L32 17M20 22V35"/><path d="M20 9V2M17 5L20 2L23 5"/>', 'Extrude: pull the outline straight up, or push it in'],
  loft: ['Loft', '<path d="M5 31L20 36L35 31L20 26Z"/><ellipse cx="20" cy="9" rx="8" ry="3.500"/><path d="M5 31L12 9.500M35 31L28 9.500M20 36V12.500"/>', 'Loft: one skin from outline to outline'],
  sweep: ['Sweep', '<path d="M7 34C7 18 14 14 32 14" stroke-dasharray="2.500 3"/><path d="M3 34H11V28H3Z" fill="currentColor"/><path d="M3 28C3 13 13 8 32 8M11 34C11 22 17 19 32 19V8"/>', 'Sweep: carry the outline along a path'],
  revolve: ['Revolve', '<path d="M20 4V36" stroke-dasharray="2.500 3"/><ellipse cx="20" cy="31" rx="13" ry="4.500"/><path d="M7 31C7 22 14 20 14 9M33 31C33 22 26 20 26 9"/><ellipse cx="20" cy="9" rx="6" ry="2.200"/>', 'Revolve: turn the outline about a line'],
  slope: ['Slope', '<path d="M4 27L20 33L36 24L27 12L13 14Z"/><path d="M4 27L13 14M20 33L27 12"/>', 'Slope: every side leans in until they meet, as a roof does'],
};
const IS = { mass: 'Solid', floor: 'Floor', roof: 'Roof', wall: 'Wall', column: 'Column', beam: 'Beam', rail: 'Rail', trim: 'Trim', planter: 'Planter', bench: 'Bench', panel: 'Panel' };
const OF = { '': 'Plain', marble: 'Marble', stone: 'Dark stone', concrete: 'Concrete', wood: 'Wood', steel: 'Steel', brass: 'Brass', glass: 'Glass' }, HOLDS = { '': 'Nothing', soil: 'Soil', gravel: 'Gravel', water: 'Water' };
const MARKS = { h: [12, 36, 96, 120, 240, 600], taper: [0, 50, 100, 150], twist: [-90, 0, 90, 180], pitch: [2, 4, 6, 8, 12, 24], over: [0, 12, 24, 36], thick: [0, 8, 12], angle: [90, 180, 270, 360], turn: [-90, -45, 0, 45, 90], phase: [0, 90, 180, 270], scale: [80, 90, 100, 110], each: [0], n: [], size: [], rise: [0], hollow: [0] };
const PER = { len: 1, deg: 1, '%': 0.5, n: 0.12, pitch: 0.08 };      // what the first pixels of a pull on a knob are worth
// What the Shape tray and the Roof tray share: knobs for numbers that come and go with what is picked, and the controls for one side of a slope
export class NumberTray extends Tray {
  constructor(s, name) {
    super(s, name); this.T = this.S.shapes; this.kn = {}; const T = this.T; this.ts = h('span', { class: 'kn-l' }, 'This side'); this.as_ = h('span', { class: 'kn-l' }, 'Upper part');
    this.gable = this.words('This side', [['slope', 'Slopes', () => T.gable(false)], ['up', 'Upright', () => T.gable(true), 'A gable']]); this.above = this.words('Upper part', [['slope', 'Slopes', () => T.upper(false)], ['up', 'Upright', () => T.upper(true), 'It stands up from there']]);
    this.hold = h('button', { class: 'tx', id: 'shRest', onclick: () => T.rest(!this.sh?.slope?.on) });
  }
  get sh() { return this.T.now; }
  // a knob for one number, made the first time it is wanted
  kob(key, q) {
    const u = UNITS[q.u], id = `${key}.${q.k}`; let K = this.kn[id]; if (!K) { K = this.kn[id] = this.knob({ notch: q.k === 'h' ? 6 : q.u === 'len' ? 1 : q.step, label: q.l, min: q.min, max: q.max, step: q.step, value: q.v, marks: (MARKS[q.k] || []).filter((m) => m >= q.min && m <= q.max), per: PER[q.u], pull: { len: 1.5, deg: 2, '%': 1.5 }[q.u] ?? q.step * 0.6, format: (v) => u.say(K?.real != null && Math.abs(K.real - v) <= Math.max(q.step, K.real - q.max) && !K.held ? K.real : v), parse: u.read, exact: q.u === 'pitch' || q.u === 'len', ...(q.u === 'pitch' ? { also: (v) => `${degreesOf(v)}, typed as 45 deg`, like: '8, 8/12 or 34 deg' } : {}), ontyped: () => { if (this.T.held) { this.T.held = null; this.T.number(''); } }, oninput: (v) => { K.real = null; K.q.turn(v); }, onchange: () => K.q.done() }); K.el.dataset.kn = q.k; }
    K.q = q; K.sizes = q.sizes || null; if (!K.held && !K.field && (K.min !== q.min || K.max !== q.max)) { K.min = q.min; K.max = q.max; K.el.setAttribute('aria-valuemin', q.min); K.el.setAttribute('aria-valuemax', q.max); K.told = false; } if (K.label !== q.l) { K.label = q.l; K.el.querySelector('.kn-l').textContent = q.l; K.el.setAttribute('aria-label', q.l); } if (!K.held && !K.field) { K.real = q.v; const was = K.v; K.set(q.v); if (was === K.v) K.tell(); } return K.el;
  }
  // numbers of the shape that is picked: tried while they turn, one step when they are let go
  of(key, q) { const T = this.T, id = T.id; q.turn = (v) => { T.whole0 ||= !!(T.in3d && T.v?.whole?.()); const op = { t: 'setShape', id, set: q.set(v), label: `${q.l} ${UNITS[q.u].say(v)}` }, bad = this.S.tryOp(op); this.op = bad ? this.op : op; T.trouble(bad); if (bad) this.tell(bad, true); T.show(); }; q.done = () => { const op = this.op; this.op = null; T.say_ = null; if (op) this.S.commit(op); this.S.drop3(); T.sync(); T.after(); }; return this.kob(key, q); }
  // numbers for what is being drawn
  to(key, q, turn, done) { q.turn = (v) => { turn(v); this.T.show(); }; q.done = done || (() => this.sync()); return this.kob(key, q); }
  live() { if (this.knobs.some((k) => k.held)) return; this.T.show(); }
  back() { this.op = null; this.T.say_ = null; this.S.drop3(); this.sync(); }
  // a small stack of controls, the same element each time, so that what is in it keeps the keyboard
  col(...L) { const k = L.map((e) => (this.no_ ||= new Map()).get(e) ?? (this.no_.set(e, this.no_.size), this.no_.size - 1)).join(), C = (this.cols ||= {}); return (C[k] ||= h('div', { class: 'col' }, ...L)).children.length === L.length ? C[k] : (C[k].replaceChildren(...L), C[k]); }
  // one side of a slope: whether it stands up, its numbers, and what it does above the height where it changes
  sideKnobs() {
    const T = this.T, N = sideNumbers(T.sh, T.side), K = N.map((q) => { const el = this.of('slope', q); this.kn[`slope.${q.k}`].disable(!!q.off); return el; }), up = N[0].off, more = N.some((q) => q.k === 'upper'); this.above.pick(N.at(-1).off ? 'up' : 'slope'); return [this.col(this.ts, this.gable), ...(more && !up ? [...K.slice(0, -1), this.col(this.as_, this.above), ...(N.at(-1).off ? [] : [K.at(-1)])] : K)];
  }
  // this stands in the middle now
  put(L) { if (L.length === this.mid.children.length && L.every((e, i) => e === this.mid.children[i])) return; this.mid.replaceChildren(...L); for (const k of this.knobs) if (k.el.isConnected) k.go(); this.s.stood(); }
  heldNow() { const sh = this.sh, T = this.T; this.hold.textContent = sh?.slope?.on ? 'Let go of the walls' : 'Rest on the walls'; this.hold.dataset.tip = sh?.slope?.on ? 'It stays where it is when they move' : 'It goes where they go, and they rise to meet it'; this.gable.pick(sh?.slope && T.side != null && sideNumbers(sh, T.side)[0].off ? 'up' : 'slope'); }
}
export class ShapeTray extends NumberTray {
  constructor(s) {
    super(s, 'Shape'); const S = this.S, T = this.T; this.dir = 2;
    this.d = this.tiles('Draw', Object.keys(DRAW).map((k) => this.tile(k, NAMES[k], svg(DRAW[k], 40, 30), (v) => T.take(v), { short: k === 'rect' ? 'Rectangle' : NAMES[k] })), 'quad');
    this.m = this.tiles('Make', Object.entries(MAKE).map(([k, [t, art, tip]]) => this.tile(k, t, svg(art, 40, 40), (v) => T.way(v), { tip })));
    this.pg = this.words('Show', [['form', 'Form', (v) => this.page(v), 'Its own numbers'], ['edge', 'Edges', (v) => this.page(v), 'Round its edges, or lean its sides'], ['copies', 'Repeat', (v) => this.page(v), 'Copies, and what changes from one to the next'], ['wave', 'Wave', (v) => this.page(v), 'An edge that waves in and out'], ['is', 'What it is', (v) => this.page(v), 'A floor, a roof, a rail...']], 'twos');
    this.go = h('button', { class: 'go', id: 'shGo', onclick: () => { if (T.path) T.endPath(); else if (T.d) T.close(); else T.settle(); } }, 'Make it'); this.in3 = h('button', { class: 'tx', id: 'shIn3', onclick: () => s.go('axon') }, 'Pull it in 3D'); this.mid = h('div', { class: 'mid shp' });
    this.out_ = h('button', { class: 'tx', id: 'shDrop', 'data-tip': 'Let it go: nothing is made of it', 'data-key': 'Esc', onclick: () => T.drop() }, 'Cancel');
    this.more = this.words('What changes', [['step', 'Spacing', () => { this.wavy = false; this.sync(); }, 'How many, how far apart, and what turns or grows from one to the next'], ['wave', 'Waves', () => { this.wavy = true; this.sync(); }, 'How the wave differs from one copy to the next']]);
    this.arc = this.words('Next side', [['line', 'Straight', () => { T.arc = false; this.sync(); }], ['arc', 'Arc', () => { T.arc = true; this.sync(); }, 'Click where the side ends, then how far it bows out']]);
    this.along = h('button', { class: 'tx', id: 'shAlong', 'data-tip': 'Point at a wall, a shape or a face and the path follows it', onclick: () => { if (T.path) { T.path.pick = !T.path.pick; T.path.pts = []; S.drop3(); T.sync(); } } }, 'Follow an edge');
    this.lift = h('button', { class: 'tx', id: 'shLift', onclick: () => T.settle() }, 'Lift this one');
    this.dirs = this.words('Copies go', [['2', 'Up'], ['0', 'Across'], ['1', 'Along'], ['round', 'Around']].map(([k, t]) => [k, t, (v) => { this.dir = v === 'round' ? v : +v; if (v === 'round' && this.sh?.repeat?.n > 1 && !this.sh.repeat.about) T.edit(repeatNumbers(this.sh, 'round')[1].set(Math.max(24, 48)), 'Set copies around'); else if (v !== 'round' && this.sh?.repeat?.about) { const { about, turn, ...r } = this.sh.repeat; T.edit({ repeat: { ...r, step: [0, 1, 2].map((q) => (q === +v ? 48 : 0)) } }, 'Set copies in a line'); } this.sync(); }]), 'twos');
    this.who = this.words('Which', [['all', 'All', () => { T.one = false; T.sync(); }], ['one', 'One', () => { T.one = true; T.copy ||= 1; T.sync(); }, 'Change one copy only. In 3D, click it']]); this.which = h('div', { class: 'num step' }, h('button', { class: 'b sm', html: '&#8249;', 'aria-label': 'The copy before', onclick: () => this.step(-1) }), (this.no = h('b', {})), h('button', { class: 'b sm', html: '&#8250;', 'aria-label': 'The next copy', onclick: () => this.step(1) })); this.off = h('button', { class: 'tx', id: 'shOff', onclick: () => { const q = ownNumbers(this.sh, T.copy)[4]; T.edit(q.set(q.v ? 0 : 1), q.v ? 'Put a copy back' : 'Left a copy out'); } }, 'Leave it out');
    this.is = this.words('What it is', KINDS.map((k) => [k, IS[k], (v) => this.kind(v)]), 'fours');
    this.of_ = this.words('Made of', Object.entries(OF).map(([k, t]) => [k, t, (v) => this.madeOf(v)]), 'fours'); this.holds = this.words('It holds', Object.entries(HOLDS).map(([k, t]) => [k, t, (v) => this.hold_(v)]), 'fours');
    this.laid = this.words('It is laid', [['fit', 'Up to what stands on it', () => this.lay(true), 'Round the foot of a stair, walls and planters, wherever they go'], ['all', 'Right through', () => this.lay(null)]]);
    this.secs = h('div', { class: 'secs' }); this.how = this.words('Skin', [['line', 'Straight', () => T.edit({ smooth: null }, 'Made a loft straight')], ['smooth', 'Smooth', () => T.edit({ smooth: true }, 'Made a loft smooth')]]); this.anew = h('button', { class: 'tx', id: 'shAnew', 'data-tip': 'Draw another outline in place of this one', onclick: () => T.anew(T.draw || 'circle') }, 'Draw anew'); this.tip = h('button', { class: 'tx', id: 'shPoint', onclick: () => T.toPoint() }, 'To a point');
    this.nx = h('span', { class: 'kn-l' }, 'Next side'); this.two = h('div', { class: 'two-t' }, this.anew, this.tip);
this.stand = this.words('It turns', [['up', 'Standing', () => this.lie(false)], ['lie', 'Lying', () => this.lie(true), 'About a level line']]);
    this.H = [this.btn('hole', 'Cut: make it a hole', () => T.cut(), '', { id: 'shCut' }), this.btn('union', 'Join: one solid with another', () => T.join(), '', { id: 'shJoin' }), this.btn('offset', 'Offset: its outline, further in or out', () => T.offset(), 'O', { id: 'shOffset' })];
    this.ways = this.words('It goes', [['in', 'In, a hollow', () => T.goes(-1)], ['out', 'Out of it', () => T.goes(1)]]);
    this.row.append(this.d, this.rule(), this.m, this.rule(), this.pg, this.mid, this.rule(), this.grid(this.H, 'one')); this.pgNow = 'form';
  }
  start() { this.T.begin(); } shut() { this.T.leave(); }
  page(v) { this.pgNow = v; this.T.one = false; this.T.sync(); }
  step(d) { const n = this.sh?.repeat?.n || 1; this.T.copy = (((this.T.copy || 0) + d) % n + n) % n; this.T.sync(); }
  kind(v) { const T = this.T, L = this.S.ids().filter((q) => T.shapes[q]); if (!L.length) T.as = v === 'mass' ? null : v; else this.S.commit({ t: 'batch', ops: L.map((id) => ({ t: 'setShape', id, set: { as: v === 'mass' ? null : v, ...(v === 'floor' ? { fit: true } : T.shapes[id].fit ? { fit: null } : {}) } })), label: `Made it a ${IS[v].toLowerCase()}` }); this.sync(); }
  all(set, label) { const T = this.T, L = this.S.ids().filter((q) => T.shapes[q]); if (L.length) this.S.commit({ t: 'batch', ops: L.map((id) => ({ t: 'setShape', id, set: set(T.shapes[id]) })), label }); this.sync(); }
  madeOf(v) { this.all(() => ({ mat: v || null }), v ? `Made of ${OF[v].toLowerCase()}` : 'Made plain'); this.sync(); }
  hold_(v) { this.all((sh) => ({ fill: v ? { down: sh.fill?.down ?? 1, mat: v } : null }), v ? `Filled with ${v}` : 'Emptied'); }
  lay(on) { this.all(() => ({ fit: on }), on ? 'Laid up to what stands on it' : 'Laid right through'); }
  // about an upright line, or about a level one: the axis is tipped over, the outline stays as it is
  lie(on) { const sh = this.sh; if (!sh) return; const F = sh.at || { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }, up = Math.abs(F.v[2]) > 0.9; if (on !== up) return; const n = [F.u[1] * F.v[2] - F.u[2] * F.v[1], F.u[2] * F.v[0] - F.u[0] * F.v[2], F.u[0] * F.v[1] - F.u[1] * F.v[0]], r = Math.max(...sh.profile.pts.map((c) => c.p[0])); this.T.edit({ at: on ? { o: [F.o[0], F.o[1], F.o[2] + r], u: [0, 0, 1], v: n.map((x) => -x) } : { o: [F.o[0], F.o[1], Math.max(0, F.o[2] - r)], u: [1, 0, 0], v: [0, 0, 1] } }, on ? 'Laid a turned shape down' : 'Stood a turned shape up'); }
  middle() {
    const T = this.T, n = T.next, sh = this.sh, base = T.drag ? sh : T.sh || sh, len = (k, l, v, o = {}) => ({ k, l, u: 'len', v, min: 0, max: 1200, step: 0.5, ...o }), up = (l = 'Height') => len('h', l, Math.abs(n.h), { min: 0.5 });
    const height = (label) => this.to('next', up(label), (v) => { n.h = v * (n.h < 0 ? -1 : 1); if (T.make !== 'loft') { const s = T.shaped(); if (s) T.trouble(this.S.tryOp({ t: 'addShape', id: 'sh-draft', shape: s })); } }, () => { if (T.make === 'loft') { T.seen(); return this.sync(); } T.settle(); });
    if (T.ring) return T.ring.pick ? [this.out_] : [this.to('ring', len('off', T.ring.d > 0 ? 'Out' : 'In', Math.abs(T.ring.d), { min: 0.5, max: 600 }), (v) => T.ringTo(v * (T.ring.d > 0 ? 1 : -1)), () => T.endRing()), this.out_];
    if (T.path) return [this.col(T.path.pts.length > 1 ? this.go : this.along, this.out_), this.to('path', len('z', 'Above floor', n.z, { min: -120, max: 600 }), (v) => { n.z = v; }), this.to('path', len('rise', 'Rise', n.rise, { min: -600, max: 1200 }), (v) => { n.rise = v; })];
    if (T.d || (T.draw && !T.out.length)) { const L = []; if ((T.d?.kind || T.draw) === 'poly') L.push(this.col(this.nx, this.arc)); if (T.d) L.push(T.d.pts.length > 2 ? this.col(this.go, this.out_) : this.out_); if (T.make === 'slope') L.push(...this.nextSlope()); return L; }
    if (T.out.length) return T.make === 'loft' ? [height('Next one up'), this.col(this.lift, this.out_)] : [...(T.out[0].host && T.out[0].host.kind !== 'slab' ? [this.ways] : []), height(T.out[0].host && T.out[0].host.kind !== 'slab' ? (n.h < 0 ? 'How deep' : 'How far') : 'Height'), this.col(this.go, ...(this.s.mode === 'plan' ? [this.in3] : []), this.out_)];
    if (T.many) return []; if (!sh) return T.make === 'slope' ? this.nextSlope() : [];
    if (this.pgNow === 'is') return sh.cut ? [this.holds, ...(sh.fill ? [this.of('fill', { k: 'down', l: 'Below the rim', u: 'len', v: sh.fill.down ?? 1, min: 0, max: 48, step: 0.25, set: (v) => ({ fill: { ...sh.fill, down: v } }) })] : [])] : [this.is, sh.as === 'floor' ? this.col(this.of_, this.laid) : this.of_]; if (this.pgNow === 'wave') return waveNumbers(sh).map((q) => this.of('wave', q));
    if (this.pgNow === 'copies') { const r = sh.repeat; if (r?.about && this.dir !== 'round') this.dir = 'round'; if (T.one && r?.n > 1) return [this.col(this.who, this.which, this.off), ...ownNumbers(base?.repeat ? base : sh, T.copy || 0).slice(0, 4).map((q) => this.of('own', q))]; const wavy = r?.n > 1 && sh.wave; if (wavy && this.wavy) return [this.col(this.who, this.more), ...copyWaves(base).map((q) => this.of('cw', q))]; const L = repeatNumbers(base, this.dir); return [this.col(this.dirs, ...(r?.n > 1 ? [this.who] : []), ...(wavy ? [this.more] : [])), ...L.map((q) => this.of(this.dir === 'round' && q.k === 'each' ? 'ring' : 'rep', q))]; }
    const N = numbersOf(base, T.sec), by = (...k) => k.map((q) => N.find((x) => x.k === q)).filter(Boolean).map((q) => this.of(sh.slope ? 'slope' : sh.make, q));
    if (this.pgNow === 'edge') { if (sh.make === 'extrude' && !sh.slope) return by('rtop', 'rfoot', 'lean'); this.noEdge ||= h('p', { class: 'fr-way' }, 'Edges can be made round on a shape that is pulled straight up'); return [this.noEdge]; }
    if (sh.slope) { if (T.side != null) return this.sideKnobs(); return [...by('pitch', 'over', 'thick'), ...(sh.slope.on || sh.as === 'roof' ? [this.hold] : [])]; }
    if (sh.make === 'loft') return [this.col(this.secs, this.how, this.two), ...by('h', 'size', 'turn')]; if (sh.make === 'revolve') return [this.stand, ...by('angle', 'hollow')]; if (sh.make === 'sweep') return by('rise', 'wide', 'deep', 'radius'); return by('h', 'taper', 'twist');
  }
  nextSlope() { const s = this.T.next.slope; return [['pitch', 'Pitch', 'pitch', s.pitch, 0.25, 36, 0.25], ['over', 'Eaves', 'len', s.over ?? 0, 0, 120, 1], ['thick', 'Thickness', 'len', s.thick ?? 0, 0, 48, 0.5]].map(([k, l, u, v, min, max, step]) => this.to('slope0', { k, l, u, v, min, max, step }, (x) => { s[k] = x; })); }
  sync() {
    const S = this.S, T = this.T; T.seen(); const sh = this.sh, side = T.out[0]?.host && T.out[0].host.kind !== 'slab', sel = S.ids().filter((q) => T.shapes[q]), pend = T.drawing(); this.d.pick(T.path ? T.path.kind : T.d?.kind || T.draw || ''); this.m.pick(T.make);
    if (!this.knobs.some((k) => k.held || k.field)) {
      if (T.side != null) this.pgNow = 'form'; this.pg.pick(this.pgNow); this.pg.style.display = !pend && sel.length === 1 && T.side == null ? '' : 'none';      // with one side of a roof in hand, only that side
      this.go.textContent = T.path ? 'End here' : T.d ? 'Close it' : side ? (T.next.h < 0 ? `Cut it ${UNITS.len.say(-T.next.h)} deep` : `Pull it ${UNITS.len.say(Math.abs(T.next.h))} out`) : `Make it ${UNITS.len.say(Math.abs(T.next.h))} high`; this.along.setAttribute('aria-pressed', `${!!T.path?.pick}`); this.ways.pick(T.next.h < 0 ? 'in' : 'out'); this.arc.pick(T.arc ? 'arc' : 'line'); this.dirs.pick(`${this.dir}`); this.who.pick(T.one ? 'one' : 'all'); this.more.pick(this.wavy ? 'wave' : 'step'); this.heldNow(); this.no.textContent = `Copy ${(T.copy || 0) + 1}`; this.off.textContent = sh?.repeat?.own?.[T.copy]?.off ? 'Put it back' : 'Leave it out'; this.is.pick(sh?.as || 'mass'); this.of_.pick(sh?.mat || ''); this.holds.pick(sh?.fill?.mat || ''); this.laid.pick(sh?.fit ? 'fit' : 'all'); this.how.pick(sh?.smooth ? 'smooth' : 'line'); this.stand.pick(Math.abs((sh?.at?.v || [0, 1, 0])[2]) > 0.9 ? 'up' : 'lie');
      if (sh?.make === 'loft') { const at = Math.min(T.sec, sh.sections.length); this.secs.replaceChildren(...[0, ...sh.sections].map((_, i) => h('button', { class: 'b sm', 'aria-pressed': `${i === at}`, 'aria-label': `Outline ${i + 1}`, 'data-sec': `${i}`, onclick: () => { T.sec = i; T.sync(); } }, `${i + 1}`)), h('button', { class: 'b sm', id: 'shAdd', 'data-tip': 'Another outline on top', 'aria-label': 'Another outline on top', onclick: () => T.addSection() }, '+'), h('button', { class: 'b sm', id: 'shLess', disabled: sh.sections.length < 2 || !at, 'data-tip': 'Take this outline out', 'aria-label': 'Take this outline out', onclick: () => T.dropSection() }, '−')); }
      this.put(this.middle());
    }
    const [cut, join, ring] = this.H; ring.setAttribute('aria-pressed', `${!!T.ring}`); cut.setAttribute('aria-pressed', `${sel.length ? sel.every((q) => T.shapes[q].cut) : !!T.cutNext}`); cut.dataset.tip = sel.length && sel.every((q) => T.shapes[q].cut) ? 'Make it solid again' : sel.length ? 'Cut: make it a hole' : 'Cut: the next one drawn is a hole'; join.disabled = !sel.length; join.setAttribute('aria-pressed', `${!!T.wait || (sel.length > 0 && sel.slice(1).concat(sel.length === 1 ? sel : []).every((q) => T.shapes[q].join))}`); const [t, bad] = T.prompt(); this.tell(t, bad);
  }
}
