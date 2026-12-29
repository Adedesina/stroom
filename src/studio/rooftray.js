// rooftray.js: the Roof tray. How an outline is drawn where there are no walls, whether the ends stand up, and the numbers: of the roof that is offered, of the one that is picked, or of one side of it.
// No kind of roof is named here: a person changes sides. All the thinking is in rooftool.js.
import { h, read, write } from './dom.js';
import { svg } from './trays.js';
import { NumberTray, DRAW } from './shapetray.js';
import { roofNumbers } from '../rooftool.js';
export class RoofTray extends NumberTray {
  constructor(s) {
    super(s, 'Roof'); const T = this.T; T.ends = read('roof-ends', 'slope') === 'gable' ? 'gable' : 'slope';
    this.d = this.tiles('Draw', [['rect', 'Rectangle'], ['poly', 'Polygon']].map(([k, t]) => this.tile(k, t, svg(DRAW[k], 40, 30), (v) => T.take(v), { tip: 'Draw the outline of a roof' })), 'quad pair'); this.over = h('button', { class: 'tx', id: 'shWalls', 'data-tip': 'A roof on all the walls of this level that have none', onclick: () => T.overWalls() }, 'Over the walls');
    this.ends = this.words('Ends', [['lean', 'Slope', () => this.end(false), 'The ends lean in as the other sides do'], ['gable', 'Gable', () => this.end(true), 'The ends stand up, and the ridge runs out to them'], ['front', 'Front', () => T.setFront(), 'For a roof that leans on the house: the side away from the house stands up, and the two beside it slope']]); this.el_ = h('span', { class: 'kn-l' }, 'Ends');
    this.bent = h('button', { class: 'tx', id: 'rfBend', 'data-tip': 'A roof whose corners can be pulled up or down one by one. The walls grow up to it', onclick: () => T.bend() }, 'Bend it'); this.go = h('button', { class: 'go', id: 'rfGo', onclick: () => { if (T.offer) T.accept(); else if (T.d) T.close(); } }, 'Make it'); this.out_ = h('button', { class: 'tx', id: 'rfDrop', 'data-tip': 'Let it go: no roof is made', 'data-key': 'Esc', onclick: () => T.drop() }, 'Cancel'); this.whole = h('button', { class: 'tx', id: 'rfAll', 'data-key': 'Esc', onclick: () => { T.side = T.mark = null; T.part = 0; T.held = null; T.sync(); } }, 'Whole roof'); this.lone = h('button', { class: 'tx', id: 'rfOne', 'data-tip': 'Every other side stands up: the whole roof is one slope, and water runs to this side', onclick: () => T.lone() }, 'One slope'); this.mid = h('div', { class: 'mid shp' });
    const r1 = this.rule(), r2 = this.rule(), e = this.col(this.el_, this.ends), w = this.col(this.over, this.hold); this.all_ = [this.d, r1, e, r2, w]; this.row.append(this.d, r1, e, this.mid, r2, w);      // with one side in hand only that side is there
  }
  start() { this.T.begin(true); } shut() { this.T.leave(); }
  end(up) { write('roof-ends', up ? 'gable' : 'slope'); this.T.setEnds(up); }
  // the numbers of a roof that is not made yet
  next() { const T = this.T, s = T.next.roof; return [['pitch', 'Pitch', 'pitch', -36, 36, 0.25], ['over', s.pitch ? 'Eaves' : 'Overhang', 'len', 0, 120, 1], ['thick', 'Thickness', 'len', 1, 48, 0.5]].map(([k, l, u, min, max, step]) => this.to('next', { k, l, u, v: s[k], min, max, step }, (x) => { s[k] = x; T.reoffer(); })); }
  middle() {
    const T = this.T; if (T.offer) return [...this.next(), this.col(this.go, this.out_)]; if (T.d || T.draw) return [...(T.d ? [T.d.pts.length > 2 ? this.col(this.go, this.out_) : this.out_] : []), ...this.next()]; if (!T.roof) return this.next();
    if (T.side != null) return [...this.sideKnobs(), T.sh.slope.pitch && !T.sh.slope.stands ? this.col(this.lone, this.whole) : this.whole]; const K = roofNumbers(T.drag ? T.now : T.sh, T.S.now.shapes).map((q) => this.of('roof', q)); return T.sh.slope.pitch || T.sh.slope.stands ? K : [...K, this.bent];
  }
  sync() {
    const T = this.T; T.seen(); this.d.pick(T.d?.kind || T.draw || ''); const e = T.endsAre(); this.ends.pick({ up: 'gable', slope: 'lean', front: 'front' }[e] || ''); for (const b of this.ends.children) { const f = b.dataset.k === 'front'; b.disabled = !e && !f; if (f) b.style.display = T.hasFront() ? '' : 'none'; }
    if (!this.knobs.some((k) => k.held || k.field)) { const flat = !(T.offer ? T.next.roof : T.roof ? T.now?.slope : T.next.roof)?.pitch; for (const q of this.all_) q.style.display = (T.roof && T.side != null && !T.offer) || (flat && (q === this.all_[1] || q === this.all_[2])) ? 'none' : ''; /* a flat roof has no ends */ this.go.textContent = T.d ? 'Close it' : 'Make it'; this.heldNow(); this.hold.disabled = !T.roof; this.put(this.middle()); } const [t, bad] = T.prompt(); this.tell(t, bad);
  }
}
