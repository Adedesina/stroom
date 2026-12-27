// lightstray.js: the Lights tool (lighting/). Three things to do with it, in the order one does them: put lights and switches in, let it lay some out, and look at what they give. The plan goes pale meanwhile,
// and what is on the ceiling is drawn over it. In 3D the same tray switches the lights on and off.
import { h } from './dom.js';
import { icon } from './icons.js';
import { tick } from './sound.js';
import { Tray, inches } from './trays.js';
import { fmtIn } from '../units.js';
import { goodOf } from '../goods.js';
import { symbol, switchMark, BANDS, assume, saysOf } from '../lighting/plan.js';
import { SWITCH, isLamp, isSwitch, lampOf, kindOf, warmth, tintOf } from '../lighting/lamps.js';
import { sig } from '../lighting/layout.js';

const KINDS = [['light_can', 'Downlight'], ['light_aim', 'Aimed'], ['lamp_flush', 'On ceiling'], ['lamp_pendant_dome', 'Pendant'], ['lamp_chandelier_ring', 'Chandelier'], ['lamp_fan_ceiling', 'Fan'], ['lamp_track', 'Track'], ['light_strip', 'Strip'], ['lamp_sconce_shade', 'Sconce'], ['light_bar', 'Bath bar'], ['light_step', 'Step light'], ['light_soffit', 'Soffit'], ['light_lantern', 'Outside wall'], [SWITCH, 'Switch']];
const DO = [['put', 'Place'], ['lay', 'Lay out'], ['see', 'See the light']];
export class LightsTray extends Tray {
  constructor(s) {
    super(s, 'Lights'); const S = this.S, T = (this.T = S.lights); this.pics = []; this.tab = this.tiles('What to do', DO.map(([k, t]) => this.tile(k, t, icon({ put: 'bulb', lay: 'plus9', see: 'daylight' }[k], { size: 24 }), (v) => this.go(v))), 'one-w lt-do'); this.mid = h('div', { class: 'mid lt' });
    this.list = h('button', { class: 'tx', id: 'ltList', 'aria-pressed': 'false', 'data-tip': 'Every kind of light: how many, lumens, watts, warmth', onclick: () => { tick(); this.s.lightList(); } }, 'List'); this.night = h('button', { class: 'tx', id: 'ltNight', 'aria-pressed': 'false', 'data-tip': 'The house at night, with these lights on', onclick: () => { tick(); this.dusk(); } }, 'At night'); this.row.append(this.tab, this.rule(), this.mid, this.rule(), h('div', { class: 'col' }, this.night, (this.stand = h('button', { class: 'tx', id: 'ltStand', 'aria-pressed': 'false', 'data-tip': 'See it as somebody standing in the house', onclick: () => { tick(); S.see3('inside'); this.sync(); } }, 'Stand inside')), this.list));
    // place
    this.K = this.tiles('What to place', KINDS.map(([k, t]) => { const c = this.pic(34, 24, (g) => (k === SWITCH ? switchMark(g, { way: 1, tail: '' }, 17, 12, 17, g.fillStyle) : symbol(g, kindOf({ sym: k }), 17, k === 'lamp_sconce_shade' || k === 'light_lantern' || k === 'light_step' ? 8 : 12, k === 'lamp_fan_ceiling' ? 7 : 8.5, { ink: g.fillStyle, fill: 'rgba(0,0,0,0)', long: 26, heads: 3 }))), b = this.tile(k, t, '', () => this.pick(k)); b.querySelector('.tl-a').append(c); return b; }), 'lt-k');
    this.k = {
      lm: this.knob({ label: 'Lumens', size: 72, min: 50, max: 4000, step: 50, value: 700, marks: [450, { v: 800, big: true }, 1100, 1600, 2600], pull: 40, format: (v) => `${v} lm`, onchange: (v) => this.lamp({ lm: v }, `${v} lm`) }),
      beam: this.knob({ label: 'Beam', size: 72, min: 10, max: 150, step: 5, value: 90, marks: [15, 25, { v: 40, big: true }, 60, { v: 90, big: true }, 120], pull: 3, format: (v) => `${v}°`, onchange: (v) => this.lamp({ beam: v }, `Beam ${v}°`) }),
      k: this.knob({ label: 'Warmth', size: 72, min: 2200, max: 5000, step: 100, value: 2700, marks: [2200, { v: 2700, big: true }, 3000, 3500, { v: 4000, big: true }, 5000], pull: 60, format: (v) => `${v} K`, lamp: () => tintOf(this.k?.k.v ?? 2700), oninput: () => this.k.k.go(), onchange: (v) => this.lamp({ k: v }, `${v} K, ${warmth(v)}`) }),
    };
    this.legs = h('div', { class: 'lt-legs' }); this.set = h('div', { class: 'lt-set' }, this.k.lm.el, this.k.beam.el, this.k.k.el); this.kinds = 'light_can';
    // lay out
    this.where = h('b', { class: 'lt-room' }); this.L = Object.fromEntries([['grid', 'Downlights', 'Evenly apart, as many as the room needs'], ['island', 'Over the island', 'Pendants over an island, or one over the table'], ['mirror', 'At the mirror', 'A sconce each side of it, or a bar over it'], ['switch', 'Switch at the door', 'One for every group of lights without a switch'], ['both', 'At both doors', 'So the lights work from either side']].map(([k, t, tip]) => [k, h('button', { class: 'tx', 'data-k': k, 'data-tip': tip, 'aria-pressed': 'false', onclick: () => { tick(); this.lay(k); } }, t)]));
    this.apart = this.knob({ label: 'Apart', size: 72, min: 36, max: 144, step: 3, value: 60, marks: [48, { v: 60, big: true }, 72, { v: 96, big: true }, 120], pull: 1.2, format: fmtIn, parse: inches, oninput: (v) => { if (T.D.offer?.k === 'grid') this.lay('grid', { apart: v / 12 }); } });
    this.use = h('button', { class: 'go', id: 'ltUse', onclick: () => { tick(); T.take(); this.sync(); } }, 'Use it'); this.no = h('button', { class: 'tx', id: 'ltNo', onclick: () => { tick(); T.leave(); this.sync(); } }, 'Leave it'); this.ans = h('div', { class: 'lt-ans' }, this.use, this.no);
    // see
    this.v = this.words('What to see', [['marks', 'Symbols', (k) => this.see(k)], ['map', 'Light map', (k) => this.see(k), 'How much light falls where, all lights on']], 'lt-v'); this.p = this.words('Where', [['30', 'At table height', () => this.plane(30), 'Worked out 30 in above the floor'], ['0', 'On the floor', () => this.plane(0)]], 'lt-v'); this.cv = this.sheet(250, 44, 'What the colors mean, in footcandles'); this.rooms = h('div', { class: 'lt-rs' }); this.dimK = this.knob({ label: 'Dimmed to', size: 72, min: 0, max: 100, step: 5, value: 100, marks: [0, 25, { v: 50, big: true }, 75, 100], pull: 2, format: (v) => (v ? `${v}%` : 'Off'), oninput: (v) => { if (this.leg) T.dim(this.leg, v / 100); this.chips(); } });
  }
  pic(w, hh, f) { const c = this.sheet(w, hh, ''); c.setAttribute('aria-hidden', 'true'); c.removeAttribute('role'); this.pics.push(() => f(c.open())); return c; }
  start() { this.T.begin(); this.go(this.s.lightsDo || 'put'); this.s.card?.show(); }
  shut() { if (this.S.placing) this.S.disarm(); this.T.end(); if (this.T.D.night && !this.S.v3d?.standing?.()) { this.T.D.night = false; if (this.S.ui.in3d) this.S.renderAll(); this.s.turn(); } if (this.s.sheetK === 'lights') this.s.shutSheet(); }
  back() { this.T.leave(); super.back(); }
  go(m) { this.mode = this.s.lightsDo = m; this.tab.pick(m); if (m !== 'lay') this.T.leave(); if (m !== 'put' && this.S.placing) this.S.disarm(); if (m === 'see' && this.S.ui.selSet.size) { const f = this.T.room(); this.S.select([]); if (f) this.S.ui.roomPt = [f.label.x, f.label.y]; } if (m !== 'see' && this.T.D.look !== 'marks') this.T.look('marks');
    this.mid.replaceChildren(...(m === 'put' ? [this.K, this.set, this.legs] : m === 'lay' ? [h('div', { class: 'lt-lay' }, this.where, h('div', { class: 'lt-ws' }, ...Object.values(this.L))), this.apart.el, this.ans] : [h('div', { class: 'col' }, this.v, this.p), h('div', { class: 'col' }, this.cv, this.rooms), h('div', { class: 'col lt-c' }, this.legs), this.dimK.el])); if (m === 'see' && this.S.ui.in3d !== true && this.T.D.look === 'marks') this.T.look('map'); this.legKey = null; this.sync(); this.ink(); this.s.stood(); }
  // ---- place ----
  pick(k) { this.kinds = k; this.T.put(k); this.sync(); }
  // what the knobs speak of: the lights that are picked, else the next one of the kind in the hand
  now() { const L = this.T.picked().filter(isLamp); return L.length ? L.map((f) => lampOf(f)) : [this.next(this.kinds)].filter(Boolean); }
  next(k) { const g = goodOf(k), [, w, d] = g.sizes[0]; return k === SWITCH ? null : lampOf({ type: 'block', sym: k, w, d, light: this.T.D.next?.[k] }, w); }
  lamp(set, label) { if (this.T.picked().some(isLamp)) { this.T.lamp(set, label); return; } if (this.kinds === SWITCH) return; const N = (this.T.D.next ||= {}); N[this.kinds] = { ...(N[this.kinds] || {}), ...set }; if (this.S.placing) this.T.put(this.kinds); this.sync(); }
  // ---- lay out ----
  lay(k, more) { const q = this.T.offer(k, more); this.sync(); return q; }
  // ---- see ----
  see(k) { this.T.look(k); this.sync(); } plane(v) { this.T.plane(v); this.sync(); }
  dusk() { const D = this.T.D, on = !(this.S.ui.in3d && D.night); D.night = on; if (on && !this.S.ui.in3d) { this.s.lightsDo = 'see'; this.s.go('axon'); if (this.s.tray === this) this.go('see'); } else this.S.renderAll(); this.s.turn(); this.sync(); }
  chips() {
    const T = this.T, L = [...T.legs().values()], P = T.picked(), mine = new Set(P.map((f) => f.leg || '')), put = this.mode === 'put', key = JSON.stringify([put, L.map((q) => [q.leg, q.lamps.length, q.switches.length + q.away.length, T.levelOf(q.leg)]), [...mine], P.length, this.leg]); if (key === this.legKey) return; this.legKey = key;
    const b = (t, on, f, tip, cls = '') => h('button', { class: `tx ${cls}`, 'aria-pressed': `${!!on}`, 'data-leg': t, 'data-tip': tip, onclick: () => { tick(); f(); } }, t), many = (q) => `${q.lamps.length} light${q.lamps.length === 1 ? '' : 's'}, ${q.switches.length + q.away.length || 'no'} switch${q.switches.length + q.away.length === 1 ? '' : 'es'}`;
    if (put) { this.legs.replaceChildren(...(P.length ? [h('span', { class: 'kn-l' }, 'On switch'), h('div', { class: 'lt-cs' }, ...L.map((q) => b(q.leg, mine.size === 1 && mine.has(q.leg), () => { T.leg(P.map((f) => f.id), q.leg); this.sync(); }, many(q))), b('New', false, () => { T.leg(P.map((f) => f.id), T.fresh()); this.sync(); }, 'A letter of their own'))] : [])); return; }
    if (this.leg && !L.some((q) => q.leg === this.leg)) this.leg = null; this.leg ||= L[0]?.leg || null;
    this.legs.replaceChildren(...(L.length ? [h('span', { class: 'kn-l' }, 'Switches'), h('div', { class: 'lt-cs' }, ...L.map((q) => { const v = T.levelOf(q.leg), e = b(q.leg, v > 0, () => { this.leg = q.leg; T.dim(q.leg, v > 0 ? 0 : 1); this.sync(); }, `${many(q)}. ${v > 0 ? 'On' : 'Off'}`, q.leg === this.leg ? 'is' : ''); return e; }))] : [h('span', { class: 'quiet' }, 'No switches yet')])); this.dimK.set(this.leg ? Math.round(T.levelOf(this.leg) * 100) : 100); this.dimK.disable(!this.leg);
  }
  sync() {
    const S = this.S, T = this.T, P = T.picked(), lamps = P.filter(isLamp), in3 = !!S.ui.in3d; this.night.setAttribute('aria-pressed', `${in3 && T.D.night}`); this.stand.classList.toggle('gone', !in3); this.stand.setAttribute('aria-pressed', `${!!S.v3d?.standing?.()}`); this.list.setAttribute('aria-pressed', `${this.s.sheetK === 'lights'}`); this.chips();
    if (this.mode === 'put') {
      const held = S.placing ? this.kinds : null, L = this.now(), a = L[0], one = (k) => L.every((q) => q[k] === a?.[k]); this.K.pick(held || ''); this.set.hidden = !a || (!!P.length && !lamps.length); if (a) { this.k.lm.set(a.lm); this.k.k.set(a.k); this.k.beam.set(a.beam || 120); this.k.beam.disable(!a.beam); } this.k.k.go();
      const sw = P.filter(isSwitch); this.tell(held ? (held === SWITCH ? (lamps.length ? 'Click a wall for the switch of these lights, or a switch that is there' : 'Click a wall, beside the door. It takes the lights of the room that have none') : `Click where it goes, as often as you like. Esc puts it away`) : lamps.length ? `${lamps.length === 1 ? S.nameOf(lamps[0].id) : `${lamps.length} lights`}: ${one('lm') && one('k') ? saysOf(a) : 'not all the same'}` : sw.length === 1 ? this.swSay(sw[0]) : in3 ? 'Click a light to pick it. Take one from the left to place it' : 'Take a light and click it into a room. Pick lights and take Switch to put them on one');
    } else if (this.mode === 'lay') {
      const rm = T.room(), q = T.D.offer; if (q && rm && rm.id !== q.room) { T.leave(); return this.sync(); } this.where.textContent = rm ? rm.name : 'Tap a room'; for (const [k, b] of Object.entries(this.L)) { b.disabled = !rm; b.setAttribute('aria-pressed', `${q?.k === k}`); } this.ans.classList.toggle('off', !q); this.use.disabled = this.no.disabled = !q; this.apart.disable(q?.k !== 'grid'); if (q?.k === 'grid') this.apart.set(Math.round(q.apart * 12)); this.tell(q ? q.say : rm ? 'Pick what to lay out. It is shown first, and only placed when you use it' : 'Tap a room in the plan, then pick what to lay out');
    } else {
      this.v.pick(T.D.look); this.p.pick(`${T.D.plane}`); for (const b of this.p.children) b.disabled = T.D.look !== 'map'; for (const e of [this.v, this.p]) e.classList.toggle('gone', in3); this.draw();
      if (in3) this.tell(T.D.night ? 'Click a letter to switch its lights. Shadows are left out, and how bright it looks is only a likeness' : 'Press At night to see the lights on'); else if (T.D.look === 'map') this.tell(assume(T.D.plane)); else this.tell('Each dashed line runs from a switch to its lights');
    }
  }
  aimIn(rm, q) { return h('input', { class: 'fi lt-aim', value: `${q.aim}`, 'aria-label': `Light ${rm.name} is meant to have, footcandles`, inputmode: 'decimal', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = `${q.aim}`; e.target.blur(); } }, onblur: (e) => { const t = e.target.value.trim(), v = parseFloat(t); if (t === `${q.aim}`) return; if (t && !(v >= 0.5 && v <= 200)) { e.target.value = `${q.aim}`; return this.S.toast('Type footcandles from 0.5 to 200, or clear it for the usual'); } this.T.aim(rm, t ? v : null); } }); }
  swSay(f) { const w = this.T.wordOf(f), L = this.T.legs().get(f.leg); return f.of && f.of !== this.S.level.id ? 'This switch works lights on another floor' : f.leg ? `Switch ${f.leg}: ${L?.lamps.length || 'no'} light${L?.lamps.length === 1 ? '' : 's'}${w.way > 1 ? `, worked from ${(L?.switches.length || 0) + (L?.away.length || 0)} places` : ''}` : 'This switch works nothing yet'; }
  draw() {
    for (const f of this.pics) f(); if (this.mode !== 'see') return; const g = this.cv.open(), T = this.T, ink = g.fillStyle, n = BANDS.length, w = 246 / n, map = T.D.look === 'map' && !this.S.ui.in3d; this.cv.classList.toggle('gone', !map); this.rooms.classList.toggle('gone', !!this.S.ui.in3d); if (map) { BANDS.forEach(([v, c], i) => { g.fillStyle = c; g.fillRect(2 + i * w, 6, w - 1.5, 16); g.fillStyle = ink; g.font = '500 10px "Helvetica Neue", Helvetica, Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(`${v}${i === n - 1 ? '+' : ''}`, 2 + i * w, 35); }); }
    const c = this.S.ui.in3d ? null : T.map(), rm = T.room(), q = rm && c?.rooms.get(rm.id), R = c ? [...c.rooms.values()].filter((r) => r.n) : []; this.rooms.replaceChildren(...(q ? [h('b', {}, rm.name), h('span', {}, `about ${sig(q.fc)} fc. Aim `, this.aimIn(rm, q)), h('small', {}, q.own ? 'The aim you gave it' : q.book ? `Handbook: ${q.book}` : '')] : [h('b', {}, R.length ? `${R.length} room${R.length === 1 ? '' : 's'} with lights` : 'No lights yet'), h('small', {}, 'Tap a room to read its light')]));
  }
}
