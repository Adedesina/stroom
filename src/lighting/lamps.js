// lamps.js: what a light is, and which switch works it (2026-12-27). A light is a piece of furniture like any other (goods.js), so it is placed, moved, copied, mirrored, undone and saved like one.
// On it, only where they differ from what its kind gives (RULES.lamp):
//   f.light  { lm, k, beam, w, tilt, dim: false, on: 'roof' }      dim false: cannot be dimmed. on 'roof': follows the slope of the roof instead of hanging at the flat ceiling
//   f.leg    'a', 'b'...: the letter of the switch leg it is on, as on an electrician's drawing: every light and every switch with one letter belong together
//   f.sw     on a switch: 'dim' | 'sensor'      f.of   on a switch: the id of the level its lights are on, where that is another one (a stair)
// Nothing points at anything else, so nothing is left hanging when a light, a switch or a whole room goes.
import { RULES } from '../rules.js';
import { place } from '../catalog.js';
import { goodOf } from '../goods.js';

export const SWITCH = 'switch_wall';
export const isLamp = (f) => !!(f?.sym && Object.hasOwn(RULES.lamp.value, f.sym)), isSwitch = (f) => f?.sym === SWITCH, isLighting = (f) => isLamp(f) || isSwitch(f);
// lamps with a plug: they stand about, and are switched where they stand unless a letter is given to them
export const plugged = (f) => /^lamp_(table|floor)_/.test(f?.sym || ''), wired = (f) => isLamp(f) && !plugged(f);
export const hangs = (f) => /^lamp_(pendant|chandelier|fan)_/.test(f?.sym || ''), recessed = (f) => /^light_(can|aim|soffit)$/.test(f?.sym || ''), outside = (f) => /^light_(soffit|lantern)$/.test(f?.sym || '');
export const kindOf = (f) => { const s = f.sym; return s === SWITCH ? 'switch' : s === 'light_can' || s === 'light_soffit' ? 'can' : s === 'light_aim' ? 'aim' : s === 'light_strip' || s === 'lamp_pendant_linear' ? 'strip' : s === 'light_bar' ? 'bar' : s === 'light_step' ? 'step' : s === 'lamp_track' ? 'track' : s === 'lamp_fan_ceiling' ? 'fan' : s === 'lamp_flush' ? 'flush' : /pendant/.test(s) ? 'pendant' : /chandelier/.test(s) ? 'chandelier' : /sconce/.test(s) || s === 'light_lantern' ? 'sconce' : 'lamp'; };
// how many heads the track has that is drawn (goods/small.js)
export const headsOf = (win) => Math.max(2, Math.min(6, Math.round(win / 16)));
// { lm, w, k, beam, how, tilt, dim, n }: of the whole lamp as it stands. win: how long it is, inches
export function lampOf(f, win = place(f).win) {
  const D = RULES.lamp.value[f.sym]; if (!D) return null; const n = D.per === 'ft' ? win / 12 : D.per === 'head' ? headsOf(win) : 1, o = f.light || {};
  return { lm: o.lm ?? Math.round(D.lm * n / 10) * 10, w: o.w ?? Math.round((o.lm ? o.lm * D.w / D.lm : D.w * n) * 10) / 10, k: o.k ?? D.k, beam: D.beam ? o.beam ?? D.beam : null, how: D.how, tilt: D.how === 'aim' ? o.tilt ?? D.tilt : 0, dim: o.dim !== false, own: !!(o.lm || o.k || o.beam || o.w) };
}
// ---------- switch legs ----------
const ABC = 'abcdefghjkmnpqrstuvwxyz';      // without i, l and o, which are read as 1 and 0
export const okLeg = (t) => /^[a-z]{1,2}$/.test(t || '');
export function nextLeg(used) { const has = new Set(used); for (const c of ABC) if (!has.has(c)) return c; for (const a of ABC) for (const b of ABC) if (!has.has(a + b)) return a + b; return 'zz'; }
export const legsUsed = (s, id = null, others = []) => [...new Set([...Object.values(s.furn).filter((f) => f.leg && !(f.of && f.of !== id)).map((f) => f.leg), ...others.flatMap((o) => Object.values(o.s.furn).filter((f) => f.leg && f.of === id).map((f) => f.leg))])];
// every leg of a level: Map letter -> { leg, lamps: [f], switches: [f here], away: [{ f, level }] on other levels }. id: of this level; others: [{ id, name, s }]
export function legsOf(s, id = null, others = []) {
  const M = new Map(), at = (k) => M.get(k) || M.set(k, { leg: k, lamps: [], switches: [], away: [] }).get(k);
  for (const f of Object.values(s.furn)) { if (!f.leg || f.hide) continue; if (isLamp(f)) at(f.leg).lamps.push(f); else if (isSwitch(f) && (!f.of || f.of === id)) at(f.leg).switches.push(f); }
  for (const o of others) if (o.id !== id) for (const f of Object.values(o.s.furn)) if (isSwitch(f) && f.leg && f.of === id && !f.hide) at(f.leg).away.push({ f, level: o });
  return new Map([...M].sort((a, b) => a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1)));
}
// the word an electrician writes at a switch. One that works its lights alone is S; two are both S3; of three and more the first and the last are S3 and those between S4. D dims, OS is a sensor
export function sayOf(f, L) { const all = L ? [...L.switches, ...L.away.map((q) => q.f)] : [f], n = all.length, i = all.findIndex((q) => q.id === f.id); return { way: n < 2 ? 1 : n === 2 || i === 0 || i === n - 1 ? 3 : 4, tail: f.sw === 'dim' ? 'D' : f.sw === 'sensor' ? 'OS' : '' }; }
export const sayText = ({ way, tail }) => `S${way > 1 ? way : ''}${tail}`, SAYS = { S: 'Switch', S3: 'One of two switches for the same lights', S4: 'One between two others for the same lights', D: 'Dims', OS: 'Goes on when somebody comes in' };

const midOf = (p) => [p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export { midOf };
// The letter a new light or switch gets. A light goes with the nearest of its own kind in the room, or gets a letter of its own; a switch goes to the lights of the room that have none yet
export function legFor(s, A, sym, at, { id = null, others = [], not = null } = {}) {
  const roomAt = (q) => { const i = Math.floor(q[0]) - (A.ox || 0), j = Math.floor(q[1]) - (A.oy || 0); return i >= 0 && j >= 0 && i < A.W && j < A.H ? A.roomOf[j * A.W + i] : -1; };
  const L = legsOf(s, id, others), P = new Map(A.furn.map((p) => [p.f.id, p])), used = legsUsed(s, id, others), me = roomAt(at), place_ = (f) => P.get(f.id) && midOf(P.get(f.id));
  if (sym !== SWITCH) { const near = A.furn.filter((p) => p.f.sym === sym && p.f.leg && p.f.id !== not && roomAt(midOf(p)) === me && far(midOf(p), at) < 48).sort((a, b) => far(midOf(a), at) - far(midOf(b), at))[0]; return near ? near.f.leg : nextLeg(used); }
  const score = [...L.values()].filter((q) => q.lamps.length).map((q) => { const D = q.lamps.map((f) => place_(f)).filter(Boolean), here = D.some((m) => roomAt(m) === me), d = Math.min(...D.map((m) => far(m, at))), bare = !(q.switches.filter((f) => f.id !== not).length + q.away.length); return [here && bare ? 0 : bare && d < 30 ? 1 : here ? 2 : 3, d, q.leg]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return score[0]?.[2] ?? nextLeg(used);
}
// Copies of lights together with their switch are a group of their own: they get a new letter. Lights copied alone stay on the leg they were on.  F: the pieces as they will be put down
export function freshLegs(s, F, id = null) {
  const by = new Map(); for (const f of F) if (f.leg) (by.get(f.leg) || by.set(f.leg, []).get(f.leg)).push(f); const used = legsUsed(s, id), to = new Map();
  for (const [leg, L] of by) if (used.includes(leg) && L.some(isSwitch) && L.some(isLamp)) { const n = nextLeg([...used, ...to.values(), ...by.keys()]); to.set(leg, n); }
  return (f) => (f.leg && to.has(f.leg) ? { ...f, leg: to.get(f.leg) } : f);
}
// ---------- the list of lights ----------
// Every type once, in the order they first appear, so that a letter stays with its type when more are added: [{ tag, sym, name, size, n, here, lm, w, k, beam, dim, by: Map level id -> n }]. levels: [{ id, s }], the lowest first
export function schedule(levels, here = null) {
  const M = new Map();
  for (const { id, s } of levels) for (const f of Object.values(s.furn)) { if (!isLamp(f) || f.hide) continue; const p = place(f), l = lampOf(f, p.win), key = [f.sym, p.win, p.din, l.lm, l.w, l.k, l.beam, l.dim].join('|'); let q = M.get(key); if (!q) { const g = goodOf(f.sym); M.set(key, (q = { key, sym: f.sym, f, name: g.n, w0: p.win, d0: p.din, h0: p.def.h, n: 0, here: 0, ids: [], ...l, plug: plugged(f) })); } q.n++; if (id === here) { q.here++; q.ids.push(f.id); } }
  return [...M.values()].map((q, i) => ({ ...q, tag: tagOf(i) }));
}
export const tagOf = (i) => (i < 26 ? String.fromCharCode(65 + i) : tagOf(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
export const tagsOf = (rows) => { const K = new Map(rows.map((r) => [r.key, r.tag])); return (p) => { const l = lampOf(p.f, p.win); return l && K.get([p.f.sym, p.win, p.din, l.lm, l.w, l.k, l.beam, l.dim].join('|')); }; };
export const wattsOf = (rows, k = 'n') => rows.reduce((a, r) => a + r.w * r[k], 0), lumensOf = (rows, k = 'n') => rows.reduce((a, r) => a + r.lm * r[k], 0);
// how warm: the word for a number of kelvin
export const warmth = (k) => (k < 2500 ? 'candle warm' : k < 2900 ? 'warm' : k < 3300 ? 'soft white' : k < 4300 ? 'neutral' : k < 5300 ? 'cool' : 'daylight');
// the color of its light, 0 to 1 each. A usual fit (Tanner Helland) of the black body; good enough for a picture
export function tintOf(k) { const t = k / 100, c = (v) => Math.max(0, Math.min(1, v / 255)); return [t <= 66 ? 1 : c(329.7 * (t - 60) ** -0.1332), c(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755), t >= 66 ? 1 : t <= 19 ? 0 : c(138.52 * Math.log(t - 10) - 305.04)]; }
