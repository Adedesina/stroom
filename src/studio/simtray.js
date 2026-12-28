// The Simulate tray: press it and see what would fall, why, and what could go under it. It never says that a building is safe.
import { h, read, write } from './dom.js';
import { tick } from './sound.js';
import { icon } from './icons.js';
import { Tray, inches } from './trays.js';
import { fmtIn } from '../units.js';
import { secName } from '../sections.js';
export class SimTray extends Tray {
  constructor(s) {
    super(s, 'Simulate'); const T = (this.T = this.S.sim); this.big = h('b', { class: 'big' }); this.sub = h('span', {}); this.who = h('div', { class: 'who' }); this.fix = h('div', { class: 'who fix' });
    this.r = this.knob({ label: 'Floors reach', min: 96, max: 720, step: 6, value: 210, marks: [120, 240, 360, 480, 600, 720], pull: 1.4, format: fmtIn, parse: inches, oninput: (v) => { this.want = v; }, onchange: () => { if (this.want) T.reach(this.want); this.sync(); } });
    this.row.append(h('div', { class: 'num tall' }, this.big, this.sub), this.who, this.rule(), this.fix, this.rule(), this.r.el, this.grid([this.btn('play', 'Once more, from the start', () => T.again(), '', { id: 'simAgain' })], 'one'));
  }
  start() { this.T.start(); } shut() { clearTimeout(this.wait); this.T.stop(); }
  live() { const d = this.T.done; if (d !== this.was) this.sync(); }
  step(d) { const n = this.T.now.R.faults.length; this.T.look((this.T.at + d + n) % n); this.sync(); }
  sync() {
    const T = this.T, Q = T.now; if (!Q) return; const R = Q.R, F = R.faults, n = F.length, at = Math.min(T.at, Math.max(0, n - 1)), f = F[at], bare = !Object.keys(this.S.state.walls).length && !Q.list.some((l) => l.fp.length), N = R.notes; this.was = T.done;
    this.r.set(Math.round(R.reach / 6) * 6); this.big.textContent = bare ? '' : n; this.sub.textContent = bare ? '' : n === 1 ? 'thing falls' : 'things fall';
    const key = JSON.stringify([Q.id, at, n, bare]); if (key !== this.key) {
      this.key = key; const b = (k, t, ic, go) => h('button', { class: 'b', 'data-st': k, html: icon(ic, { size: 20 }), 'aria-label': t, 'data-tip': t, onclick: () => { tick(); this.step(go); this.row.querySelector(`[data-st=${k}]`)?.focus(); } });
      const where = f && (T.many() ? `${{ floor: 'The floor over', roof: 'The roof of', member: 'On', shape: 'On' }[f.kind]} ${T.levelName(f.level)}` : { floor: 'The floor', roof: 'The roof', member: 'A part of the frame', shape: 'The roof' }[f.kind]);
      this.who.replaceChildren(h('b', {}, bare ? 'Nothing to try yet' : f ? where : 'Nothing fell'), h('span', { class: f ? 'warn' : 'quiet' }, bare ? 'Draw some walls first' : f ? `${f.why}${/[.]$/.test(f.why) ? '' : '.'}` : 'With the weight Stroom counts. That is not proof: an engineer decides'), ...(n > 1 ? [h('div', { class: 'steps' }, b('b', 'The one before', 'back', -1), b('n', 'The next one', 'next', 1))] : []));
      this.fix.replaceChildren(...(f ? [h('span', { class: 'quiet' }, 'Looking for something to put under it')] : bare ? [] : [h('span', { class: 'quiet' }, this.held()), ...(this.free() ? [h('button', { class: 'go', id: 'simHold', onclick: () => this.which() }, 'Which walls hold them?')] : [])])); clearTimeout(this.wait); if (f) this.wait = setTimeout(() => { if (this.T.on && this.key === key) this.offer(at, f); }, 60);
    }
    this.tell(bare ? 'Simulate shows what would fall in what is drawn' : this.taken(R, N));
  }
  // a floor over a level where no wall is said to hold it: its weight is not on its way down yet
  free() { const T = this.T.now; return T.R.levels.some((r, i) => T.R.over[i]?.length && !Object.values(r.s.walls).some((w) => w.bears === true) && !Object.keys(r.s.beams || {}).length); }
  which() { tick(); write('takeoff', { ...(read('takeoff', {}) || {}), trade: 'foundation' }); this.s.takeoff(); document.querySelector('#toHold')?.scrollIntoView({ block: 'start' }); }
  held() { const Q = this.T.now, m = Q.R.notes.framed; return m ? 'Walls, columns and beams hold every floor and roof that was tried' : 'The walls hold every floor and roof that was tried'; }
  taken(R, N) { return `${R.typed ? `Floors are taken to reach ${fmtIn(Math.round(R.reach))}` : 'Where no joists are drawn, floors are taken as ordinary wood ones, 2 × 12. Trusses, steel and concrete reach farther: set it at the right'}. ${N.lintels ? `${N.lintels} opening${N.lintels > 1 ? 's' : ''} without a lintel ${N.lintels > 1 ? 'are' : 'is'} not tried. ` : ''}${N.unsure ? `${N.unsure} part${N.unsure > 1 ? 's' : ''} could not be worked out and ${N.unsure > 1 ? 'are' : 'is'} taken to hold. ` : ''}Wind and shaking are not in it`; }
  offer(n, f) {
    const T = this.T, q = T.offer(n), R = T.now.R, before = R.faults.findIndex((g) => g.level < f.level); if (q) {
      const say = (k) => { const D = new Map(q.ops.filter((o) => o.kind === k).map((o) => [o.id, secName((o.el || o.set).sec)])); return [...new Set(D.values())].join(', '); };
      const words = `${q.beams} beam${q.beams > 1 ? 's' : ''}${q.columns ? ` and ${q.columns} column${q.columns > 1 ? 's' : ''}` : ''}`; this.fix.replaceChildren(h('button', { class: 'go', id: 'simFix', onclick: () => { tick(); T.take(n); this.sync(); } }, q.larger ? `Make ${q.beams === 1 ? 'the beam' : `${q.beams} beams`} larger${q.columns ? `, with ${q.columns} column${q.columns > 1 ? 's' : ''}` : ''}` : `Put ${words} under it`), h('span', { class: 'quiet' }, `Beams ${say('beam')}${q.columns ? `. Columns ${say('column')}` : ''}${q.left > 9 ? '. Part of it still falls' : ''}`));
    } else this.fix.replaceChildren(h('b', {}, before >= 0 ? 'First the one below it' : 'What would help'), h('span', { class: 'quiet' }, before >= 0 ? `It has nothing to stand on while ${T.levelName(R.faults[before].level)} falls` : f.kind === 'member' || f.by?.length ? 'Give it something to stand on, or make it larger, under Structure' : f.kind === 'shape' ? 'Put walls or beams under it, all the way down to the ground' : 'A wall under it, or beams with columns, all the way down to the ground'));
  }
}
