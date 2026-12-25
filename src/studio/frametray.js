// frametray.js: the Structure tray. What to draw on the left, then its size, what it is made of or what is round it, a page at a time, and its cross-section drawn as it is. All the thinking is in frametool.js.
import { h } from './dom.js';
import { svg } from './trays.js';
import { NumberTray } from './shapetray.js';
import { FIRST, inMat, depthSteps, atDepth } from '../frametool.js';
import { MATS, GRADES, SIZES, STEEL, BARS, outlineOf, barsAt, depthOf, widthOf, steelList, secName, gradeOf, num } from '../sections.js';
import { outRings } from '../framing.js';
import { memberSay, feetIn, USE } from '../structure.js';
const ART = { column: '<path d="M15 4h10v22H15zM9 26h22M9 4h22"/>', beam: '<path d="M4 9h32v6H4zM8 15v11M32 15v11"/>', joist: '<path d="M7 5v20M14 5v20M21 5v20M28 5v20M35 5v20M4 5h34M4 25h34"/>', lintel: '<path d="M4 26V4h32v22M12 26V13h16v13M9 8h22v5H9z"/>' }, FAM = [['W', 'Wide flange'], ['C', 'Channel'], ['HSS', 'Tube'], ['L', 'Angle']];
const near = (L, v) => L.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(L[b] - v) ? i : b), 0);
export class FrameTray extends NumberTray {
  constructor(s) {
    super(s, 'Structure'); const S = this.S, T = (this.T = S.frames);
    this.d = this.tiles('Draw', [['column', 'Column', 'Click where it stands, or drag for a row'], ['beam', 'Beam', 'Click one support, then the other'], ['joist', 'Joists', 'Drag across a room, then type how far apart'], ['lintel', 'Lintel', 'Click a door or a window']].map(([k, t, tip]) => this.tile(k, t, svg(ART[k], 40, 30), (v) => { if (S.ui.in3d) s.go('plan'); T.take(v); }, { tip })), 'quad');
    this.pg = this.words('Show', [['size', 'Size', (v) => this.page(v)], ['mat', 'Material', (v) => this.page(v)], ['out', 'Outside', (v) => this.page(v), 'Bare, or something round it. Only what is inside carries'], ['load', 'Load', (v) => this.page(v), 'What it carries']], 'twos');
    this.mats = this.words('Material', Object.entries(MATS).map(([k, t]) => [k, { sawn: 'Solid', built: 'Built up', timber: 'Timber', glulam: 'Glulam', lvl: 'Veneer', steel: 'Steel', concrete: 'Concrete' }[k], (v) => this.sec_(inMat(this.sec, v, this.post)), t]), 'fours');
    this.fam = this.words('Steel shape', FAM.map(([k, t]) => [k, t, () => { const L = steelList(k), d = depthOf(this.sec), q = L.reduce((a, b) => (Math.abs(b.d - d) < Math.abs(a.d - d) ? b : a)); this.sec_({ mat: 'steel', grade: k === 'HSS' ? 'A500C' : k === 'W' ? 'A992' : 'A36', name: q.name }); }]), 'twos');
    this.grade = h('button', { class: 'tx', id: 'frGrade', 'data-tip': 'Press for the next strength', onclick: () => { const K = Object.keys(GRADES[this.sec.mat]); this.sec_({ ...this.sec, grade: K[(K.indexOf(this.sec.grade) + 1) % K.length] }); } });
    this.out = this.words('Outside', [['bare', 'Bare', () => this.set_({ out: null }, 'Left it bare')], ['wrap', 'Wrapped', () => this.set_({ out: { k: 'wrap', t: 0.75, mat: 'wood' } }, 'Wrapped it in boards')], ['drawn', 'Drawn', () => this.profile(), 'Its outside is the outline of a shape you drew']]);
    this.holds_ = this.words('It', [['yes', 'Carries', () => this.set_({ bears: null }, 'It carries')], ['no', 'Only for show', () => this.set_({ bears: false }, 'Only for show'), 'It holds nothing and is not counted']]);
    this.use = this.words('On it', Object.entries(USE).map(([k, t]) => [k, t, () => this.set_({ use: k === 'floor' ? null : k }, `Load: ${t.toLowerCase()}`)]), 'threes'); this.hm = h('span', { class: 'kn-l' }, 'On it');
    this.pic = this.sheet(104, 96, 'Its cross-section'); this.cap = h('span', { class: 'fr-cap' }); this.go = h('button', { class: 'go', id: 'frPlay', onclick: () => { if (T.play) T.stopPlay(); else T.startPlay(); T.sync(); } }, 'Play');
    this.mid = h('div', { class: 'mid shp' }); this.row.append(this.d, this.rule(), this.pg, this.mid, this.rule(), h('div', { class: 'fr-pic' }, this.pic, this.cap), this.rule(), this.go); this.pgNow = 'size';
  }
  get kind() { const el = this.T.el; return el ? (el.at ? 'column' : el.role) : this.T.kind || 'beam'; } get post() { return this.kind === 'column'; }
  get sec() { const el = this.live_ || this.T.el; return el?.sec || this.T.next[this.kind]; }
  start() { this.T.begin(); } shut() { this.T.leave(); }
  page(v) { this.pgNow = v; this.sync(); }
  // a change to what is picked, one step; or to what is drawn next
  set_(set, label) { const T = this.T, id = T.id; if (!id) return this.tell('Pick a beam or a column first', true); this.S.commit({ t: 'setMember', id, set, label }); T.sync(); }
  sec_(sec, label = `Made it ${secName(sec)}`) { const T = this.T; if (T.id) { const no = memberSay(this.post ? 'column' : 'beam', { ...T.el, sec }); if (no) return this.tell(no[0].toUpperCase() + no.slice(1), true); this.S.commit({ t: 'setMember', id: T.id, set: { sec }, label }); } else T.next[this.kind] = sec; T.sync(); }
  // the outline of a shape that was drawn, put round the core with its top (or, round a column, its middle) in the middle
  profile() {
    const S = this.S, el = this.T.el; if (!el) return this.tell('Pick a beam or a column first', true); const L = Object.values(S.state.shapes || {}).filter((sh) => !sh.cut && sh.profile?.pts?.length > 2), sh = L.at(-1); if (!sh) return this.tell('First draw the outline with Shape, on the plan, then come back', true); const P = sh.profile.pts.map((c) => c.p || c), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, top = Math.min(...ys), my = (top + Math.max(...ys)) / 2;
    if (sh.profile.pts.some((c) => c.b)) return this.tell('Its outline has round sides. Only straight ones can go round a beam yet', true); const pts = P.map(([x, y]) => [x - cx, el.at ? y - my : top - y]), T = this.T, no = memberSay(el.at ? 'column' : 'beam', { ...el, out: { k: 'drawn', pts } }); if (no) return this.tell(no[0].toUpperCase() + no.slice(1), true); this.set_({ out: { k: 'drawn', pts, mat: 'wood' } }, `Put the outline of ${sh.name || 'a shape'} round it`);
  }
  // a number of what is picked, tried while it turns; or of what is drawn next
  num_(k, l, v, o, set) { const T = this.T, q = { k, l, u: 'len', v, min: 0, max: 100, step: 1, ...o }; if (!T.id) return this.to('next', q, (x) => { const e = set(x); if (e.sec) T.next[this.kind] = e.sec; else if (e.row) T.gap = e.row.s; this.draw(); }); q.turn = (x) => { const op = { t: 'setMember', id: T.id, set: set(x), label: l }, no = this.S.tryOp(op); if (no) this.tell(no, true); else this.op = op; this.draw(); }; q.done = () => { const op = this.op; this.op = null; if (op) this.S.commit(op); this.S.drop3(); T.sync(); }; return this.kob('own', q); }
  size() {
    const sec = this.sec, out = [], T = this.T, el = T.el; if (sec.mat === 'steel') { const L = depthSteps(sec).map((q) => q.d); out.push(this.num_('d', 'Depth', depthOf(sec), { min: Math.floor(L[0]), max: Math.ceil(L.at(-1)), step: 0.1, sizes: L }, (v) => ({ sec: atDepth(sec, v) }))); const same = steelList(STEEL[sec.name].k).filter((q) => Math.round(q.d) === Math.round(depthOf(sec))), i = same.findIndex((q) => q.name === sec.name); out.push(this.col(h('span', { class: 'kn-l' }, 'Weight'), this.lighter ||= h('button', { class: 'tx', onclick: () => this.wt(-1) }, 'Lighter'), this.heavier ||= h('button', { class: 'tx', onclick: () => this.wt(1) }, 'Heavier'))); this.lighter.disabled = i <= 0; this.heavier.disabled = i >= same.length - 1; }
    else { const Z = SIZES[sec.mat]; out.push(this.num_('d', sec.round ? 'Across' : 'Depth', sec.d, { min: Math.min(...Z.d), max: Math.max(...Z.d), step: 0.125, sizes: Z.d }, (v) => ({ sec: { ...sec, d: Z.d[near(Z.d, v)] } }))); if (sec.mat === 'built' || sec.mat === 'lvl') out.push(this.num_('n', 'Plies', sec.n || 1, { u: 'n', min: 1, max: 4 }, (v) => ({ sec: { ...sec, n: Math.round(v) } }))); else if (!sec.round && Z.b.length > 1) out.push(this.num_('b', 'Width', sec.b, { min: Z.b[0], max: Z.b.at(-1), step: 0.125, sizes: Z.b }, (v) => ({ sec: { ...sec, b: Z.b[near(Z.b, v)] } }))); }
    if (sec.mat === 'concrete') { const B = sec.bars || {}, bar = (k, l) => [this.num_(`${k}n`, l, B[k]?.[0] || 0, { u: 'n', min: 0, max: 8 }, (v) => ({ sec: { ...sec, bars: { ...B, [k]: v ? [Math.round(v), B[k]?.[1] || 6] : null } } })), this.num_(`${k}z`, 'Bar size', B[k]?.[1] || 6, { u: 'n', min: 3, max: 11 }, (v) => ({ sec: { ...sec, bars: { ...B, [k]: [B[k]?.[0] || 2, Math.round(v)] } } }))]; out.push(...bar('bot', 'Bars below'), ...bar('top', 'Bars above')); if (B.tie) out.push(this.num_('tie', 'Ties every', B.tie[1], { min: 3, max: 24 }, (v) => ({ sec: { ...sec, bars: { ...B, tie: [B.tie[0], v] } } }))); }
    if (this.kind === 'joist') out.push(this.num_('s', 'Apart', el?.row?.s ?? T.gap, { min: 4, max: 48, step: 1 }, (v) => ({ row: { ...(el?.row || {}), s: v } }))); if (el?.role === 'beam' || el?.role === 'joist') out.push(this.num_('drop', 'Under ceiling', el.drop || 0, { min: 0, max: 48, step: 0.5 }, (v) => ({ drop: v || null, top: null }))); return out;
  }
  wt(d) { const s = STEEL[this.sec.name], L = steelList(s.k).filter((q) => Math.round(q.d) === Math.round(s.d)).sort((a, b) => a.wt - b.wt), i = L.findIndex((q) => q.name === s.name) + d; if (L[i]) this.sec_({ ...this.sec, name: L[i].name }); }
  middle() {
    const T = this.T, el = T.el; if (T.play) return [this.times()]; if (this.pgNow === 'mat') { this.grade.textContent = gradeOf(this.sec)?.name || ''; return [this.mats, ...(this.sec.mat === 'steel' ? [this.fam] : []), this.grade]; }
    if (this.pgNow === 'out') return [this.out, ...(el?.out?.k === 'wrap' ? [this.num_('t', 'Boards', el.out.t, { min: 0.25, max: 6, step: 0.25 }, (v) => ({ out: { ...el.out, t: v } }))] : []), this.holds_];
    if (this.pgNow === 'load') return [this.col(this.hm, this.use), ...(el && el.role !== 'joist' && !el.at ? [this.num_('wide', el.wide == null ? 'Floor, found' : 'Floor strip', (el.wide ?? this.strip()) * 12, { min: 0, max: 480, step: 6 }, (v) => ({ wide: v / 12 }))] : [])]; return this.size();
  }
  strip() { const r = this.S.work()?.of(this.T.id); return r?.strip ? ((r.strip[0] || 0) + (r.strip[1] || 0)) / 12 : 0; }
  times() { const T = this.T; return this.to('play', { k: 'times', l: 'People and furniture', u: 'x', v: T.play.times, min: 0, max: 10, step: 0.05 }, (v) => T.setTimes(v)); }
  sync() {
    const T = this.T, el = T.el; this.d.pick(T.kind && !T.id && T.S.ui.tool === 'frame' ? T.kind : ''); this.pg.pick(T.play ? '' : this.pgNow); this.mats.pick(this.sec.mat); if (this.sec.mat === 'steel') this.fam.pick(STEEL[this.sec.name].k); this.out.pick(el?.out?.k || 'bare'); this.holds_.pick(el?.bears === false ? 'no' : 'yes'); this.use.pick(el?.use || 'floor'); for (const b of this.pg.children) b.style.display = T.play ? 'none' : ''; this.go.textContent = T.play ? 'Stop' : 'Play'; this.go.dataset.tip = T.play ? 'Back to the drawing' : 'Load it and watch what sags, and what reaches its limit first';
    if (!this.knobs.some((k) => k.held || k.field)) this.put(this.middle()); this.draw(); const [t, bad] = T.prompt(); this.tell(t, bad); T.say_ = null;
  }
  // the section at its true proportions: what carries is dark, what is round it is an outline, bars are dots
  draw() {
    const g = this.pic?.open?.(); if (!g) return; const T = this.T, el = this.S.now && T.id ? (this.S.now.columns?.[T.id] || this.S.now.beams?.[T.id]) : null, sec = el?.sec || this.T.next[this.kind], out = el && outRings(el), R = outlineOf(sec), P = [...R.flat(), ...(out ? out[0] : [])], y = el?.at && out ? -depthOf(sec) / 2 : 0, xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), W = Math.max(...xs) - Math.min(...xs), H = Math.max(...ys) - Math.min(...ys), k = Math.min(92 / W, 84 / H), X = (x) => 52 + (x - (Math.max(...xs) + Math.min(...xs)) / 2) * k, Y = (z) => 48 - (z - (Math.max(...ys) + Math.min(...ys)) / 2) * k, path = (L, dy = 0) => { g.beginPath(); for (const r of L) { r.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1] + dy)) : g.moveTo(X(p[0]), Y(p[1] + dy)))); g.closePath(); } };
    if (out) { path([out[0]]); g.stroke(); } path(R, el?.at && out ? depthOf(sec) / 2 : 0); if (sec.mat === 'steel') g.fill('evenodd'); else { g.globalAlpha = 0.16; g.fill(); g.globalAlpha = 1; g.stroke(); } for (const [x, z, r] of barsAt(sec)) { g.beginPath(); g.arc(X(x), Y(z), Math.max(1.6, r * k), 0, 7); g.fill(); } this.cap.textContent = secName(sec);
  }
}
