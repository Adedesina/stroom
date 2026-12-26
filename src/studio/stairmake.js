// stairmake.js: how a stair is made, in the Studio: the Make page of the stair tray (four looks, then the few values used most) and the rest on the stair's card, a group at a time.
// All of it is `build` (docs/geometry/STAIRS.md, section 1), changed by a setStair like any other. What cannot be built is not taken, and the reason said (stairpull.js, refuse)
import { h } from './dom.js';
import { svg } from './trays.js';
import { fmtIn, parseLength } from '../units.js';
import { bendRun } from '../stairs.js';
import { KINDS, WALL, HAND, POSTS, kindOf, bodyOf } from '../stairkinds.js';

const inches = (t) => (/^\s*-?\d+(\.\d+)?\s*$/.test(t) ? parseFloat(t) : parseLength(t)?.inches ?? NaN), SIDES = [['l', 'left'], ['r', 'right']];
const ART = {
  sculpted: '<path d="M4 35C15 34 24 26 36 17V7C24 16 15 24 4 25.500Z" fill="currentColor" stroke="none"/><path d="M4 22C15 20 24 12 36 3" stroke-width="1.100"/>',
  strings: '<path d="M4 31L32 9M8 36L36 14" stroke-width="2"/><path d="M8 27.500H15M15 22H22M22 16.500H29" stroke-width="2.600"/><path d="M5 17L30 -1" stroke-width="1"/>',
  slab: '<path d="M4 34V30H11V24.500H18V19H25V13.500H32V8H36V16L13 34Z" fill="currentColor" stroke="none"/><path d="M6 17L31 -2" stroke-width="1"/>',
  before: '<path d="M4 34V30H11V34ZM11 30V24.500H18V30ZM18 24.500V19H25V24.500ZM25 19V13.500H32V19Z"/>',
};
// the same change for a side wall or a rail on both sides, where there is one
const both = (B, part, set) => ({ ...B, [part]: Object.fromEntries(['l', 'r'].map((x) => [x, B[part]?.[x] ? { ...B[part][x], ...set } : null])) }), first = (B, part) => B?.[part]?.l || B?.[part]?.r || null;

const lamp = (l, r) => `<path d="M8 33V12M32 33V12M8 26H32M8 19H32" stroke-width="0.8"/>${l ? '<path d="M12 31V13" stroke-width="3"/>' : ''}${r ? '<path d="M28 31V13" stroke-width="3"/>' : ''}`, LAMP = { no: lamp(), both: lamp(1, 1), l: lamp(1), r: lamp(0, 1) };

// ---------- the tray's page ----------
export class MakePage {
  constructor(tray) {
    this.t = tray; const S = (this.S = tray.S); this.k = tray.tiles('How it is made', Object.entries(KINDS).map(([k, q]) => tray.tile(k, q.t, svg(ART[k], 40, 40), (v) => this.kind(v), { tip: q.tip })));
    const K = (id, label, min, max, marks, o = {}) => (this[id] = tray.knob({ label, min, max, step: 0.5, marks, value: marks[1] ?? min, pull: 0.6, format: fmtIn, parse: inches, ...o, oninput: (v) => this.turn(id, v), onchange: () => tray.settle() }));
    K('foot', 'Foot', 24, 240, [44, 60, 96, 120], { step: 1, pull: 1.5 }); K('up', 'Sides high', 2, 72, [6, 36, 42], { step: 1, pull: 0.8 }); K('rail', 'Rail high', 24, 48, [34, 36, 42], { pull: 0.4 }); K('waist', 'Slab', 2, 24, [6, 8, 12], { pull: 0.3 });
    const SW = { marble: '<path d="M6 32H34V24H6Z"/><path d="M8 30c6-1 6-5 12-4s6 3 13-1" stroke-width="0.7"/>', stone: '<path d="M6 32H34V24H6Z" fill="currentColor"/>', concrete: '<path d="M6 32H34V24H6Z"/><path d="M10 28h1M17 27h1M25 29h1M30 27h1" stroke-width="2"/>', wood: '<path d="M6 32H34V24H6Z"/><path d="M6 27c8-2 20 2 28 0M6 30c10-2 18 1 28-1" stroke-width="0.8"/>', steel: '<path d="M6 24H34M6 32H34M20 24V32" stroke-width="2.2"/>' };
    // the Finish page of a stair with a make of its own: its steps, and the strip of light. The rest is on the card
    this.fm = tray.tiles('Steps of', Object.keys(SW).map((k) => tray.tile(k, `Steps of ${MAT.find((q) => q[0] === k)[1].toLowerCase()}`, svg(SW[k], 40, 40), (v) => this.set((B) => ({ ...B, finish: { tread: 1.25, riser: 0.75, nose: 1, round: 0.25, ...B.finish, mat: v } }), `Steps of ${v}`), { short: MAT.find((q) => q[0] === k)[1] })));
    this.lt = tray.tiles('Light', [['no', 'No light', 'None'], ['both', 'Light at both sides', 'Both'], ['l', 'Light on the left', 'Left'], ['r', 'Light on the right', 'Right']].map(([k, t, s]) => tray.tile(k, t, svg(LAMP[k], 40, 40), (v) => this.set((B) => ({ ...B, light: v === 'no' ? null : { w: 0.5, warm: 2700, ...B.light, l: v !== 'r', r: v !== 'l' } }), t), { short: s })));
    this.fin = [this.fm, tray.rule(), h('div', { class: 'col' }, h('span', { class: 'kn-l' }, 'Hidden light'), this.lt)];
    this.none = h('span', { class: 'quiet' }, 'Material and railings are on Finish'); this.mid = h('div', { class: 'mid' }); this.el = [this.k, tray.rule(), this.mid];
  }
  get st() { const q = this.t.q; return q?.shape === 'runs' ? q : null; }
  // of the stair that is held, or of the next one. What nobody chose yet is what a free line starts with
  get build() { const st = this.st, S = this.S; if (this.t.q) return st?.build || null; const L = S.ui.stairLast; return L?.build !== undefined ? L.build : S.ui.stairFree ? KINDS.sculpted.build : null; }
  get kindNow() { const B = this.build; return kindOf({ build: B }); }
  kind(k) {
    const S = this.S, q = this.t.q; if (q && !this.st) S.toast('Make it editable first: pick "Draw it as runs" on its card'); else { S.ui.stairLast = { ...(S.ui.stairLast || {}), kind: k, build: structuredClone(KINDS[k].build) }; if (q) { if (this.kindNow !== k) S.commit({ t: 'setStair', id: q.id, set: S.pull.kindSet(S.state.stairs[q.id], k), label: `Stair made: ${KINDS[k].t.toLowerCase()}` }); } else if (S.ui.stairDraft?.pts?.length && S.pull.cur) S.pull.hover({ x: S.pull.cur[0], y: S.pull.cur[1] }, false); } this.t.sync();
  }
  set(f, label) { const S = this.S, q = this.t.q, B = this.build; if (!B) return; if (q) S.commit({ t: 'setStair', id: q.id, set: { build: f(B) }, label }); else S.ui.stairLast = { ...(S.ui.stairLast || {}), kind: this.kindNow, build: f(B) }; this.t.sync(); }
  turn(id, v) {
    const S = this.S, B0 = this.t.q ? S.state.stairs[this.t.q.id]?.build : this.build; if (!B0) return; let set;
    if (id === 'foot') { const st = S.state.stairs[this.t.q?.id]; if (!st) return; set = S.pull.footSet(st, v); }
    else set = { build: id === 'up' ? both(B0, 'side', { up: v, ...(B0.side?.l?.endUp != null || B0.side?.r?.endUp != null ? { endUp: Math.max(1, v - 4) } : {}) }) : id === 'rail' ? both(B0, 'rail', { up: v }) : { ...B0, waist: v } };
    if (this.t.q) this.t.attempt({ t: 'setStair', id: this.t.q.id, set, label: `${{ foot: 'Foot of a stair', up: 'Side height of a stair', rail: 'Handrail height of a stair', waist: 'Slab of a stair' }[id]} ${fmtIn(v)}` }); else { S.ui.stairLast = { ...(S.ui.stairLast || {}), kind: this.kindNow, ...set }; } this.t.say();
  }
  sync() {
    const B = this.build, st = this.st, k = this.kindNow; this.k.pick(this.t.lift || (this.t.q && !st) ? '' : k); const f = st && this.S.solved.stairs.find((x) => x.id === st.id)?.frames?.[0], side = first(B, 'side'), rail = first(B, 'rail'), w0 = f?.half?.at ? null : st?.runs[0].wide?.[0], foot = st ? (w0 || st.runs[0].wide?.[0] ? st.runs[0].wide[0].l + st.runs[0].wide[0].r : st.width) : null;
    const L = !B ? [this.none] : [...(st ? [this.foot.el] : []), ...(side ? [this.up.el] : []), ...(rail ? [this.rail.el] : []), ...(B.hold !== 'strings' ? [this.waist.el] : [])], sig = L.map((e) => (e === this.none ? 'n' : [...'furw'][[this.foot.el, this.up.el, this.rail.el, this.waist.el].indexOf(e)])).join(''); if (sig !== this.sig) { this.sig = sig; this.mid.replaceChildren(...L); for (const k of [this.foot, this.up, this.rail, this.waist]) k.go(); this.t.s.stood?.(); }
    if (B) { this.fm.pick(B.finish?.mat || ''); this.lt.pick(!B.light ? 'no' : B.light.l && B.light.r ? 'both' : B.light.l ? 'l' : B.light.r ? 'r' : 'no'); }
    if (foot != null) this.foot.set(foot); if (side) this.up.set(side.up ?? 36); if (rail) this.rail.set(rail.up ?? 36); if (B) this.waist.set(B.waist ?? 8);
  }
}

// ---------- the card ----------
const MAT = [['plaster', 'Plaster'], ['concrete', 'Concrete'], ['marble', 'Marble'], ['stone', 'Dark stone'], ['wood', 'Wood'], ['paint', 'Painted wood'], ['steel', 'Steel'], ['brass', 'Brass']];
// "Run 1 turns": a stair of this make knows how much room there is over its steps, so it may go round more than once (a spiral round its pole). What does not fit is refused like any other edit
function rounder(S, id, st, q) {
  const k = +/^Run (\d+) turns$/.exec(q.l || '')?.[1] - 1, f = k >= 0 && (S.A.stairs || []).find((x) => x.id === id)?.frames?.[k]; if (!f || f.line) return q;
  return { ...q, f: (t) => { const v = parseFloat(String(t).replace(/[^0-9.+-]/g, '')); if (!(Math.abs(v) >= 345)) return q.f(t); if (Math.abs(v) > 1440) return S.toast('Type how far the run turns, like 90 right or 450 left (4 times round at most)'); S.commit({ t: 'setStair', id, set: { runs: bendRun(st, f, k, (/l/i.test(t) ? -1 : 1) * v * Math.PI / 180 / f.L) }, label: `Run ${k + 1} of a stair turns ${Math.abs(v)}°` }); } };
}
export function makeGroups(S, id, st, size) {
  const B = st.build; if (!B) return null; size = size.map((q) => rounder(S, id, st, q)); const op = (build, label) => ({ t: 'setStair', id, set: { build }, label }), put = (build, label) => S.commit(op(build, label)), G = [['Size', size]];
  // a length: typed, or its name pulled left and right
  const len = (l, v, min, max, to, label, step = 0.125) => ({ l, v: fmtIn(v), f: (t) => { const i = inches(t); if (!Number.isFinite(i)) return S.toast('Type a size like 6, 1.5 or 3\'6'); if (i < min || i > max) return S.toast(`${l}: from ${fmtIn(min)} to ${fmtIn(max)}`); put(to(i), `${label} ${fmtIn(i)}`); }, pull: { v, step, min, max, say: fmtIn, op: (i) => op(to(i), `${label} ${fmtIn(i)}`), try: (o) => { S.tryStair(o); return null; } } });
  const pick = (l, v, L, to, label) => ({ l, v, to, pick: L, f: (k) => put(to(k), `${label}: ${(L.find((q) => q[0] === k)?.[1] || k).toLowerCase()}`) }), YES = [['yes', 'Yes'], ['no', 'No']], F = B.finish;
  const held = pick('Held by', B.hold || 'slab', [['slab', 'A slab'], ['strings', 'Strings']], (k) => ({ ...B, hold: k, under: k === 'strings' ? 'open' : B.under === 'open' ? 'smooth' : B.under, ...(k === 'strings' && F && !F.tread ? { finish: { ...F, tread: 1.5 } } : {}) }), 'Stair held by'); held.f = (k) => { const b = held.to(k); S.commit({ t: 'setStair', id, set: { build: b, mat: bodyOf(b, st.mat) }, label: `Stair held by: ${k === 'slab' ? 'a slab' : 'strings'}` }); };
  G.push(['Body', [held, { l: 'Made of', v: st.mat || (B.hold === 'strings' ? 'wood' : 'concrete'), pick: MAT.filter((q) => (B.hold === 'strings' ? ['wood', 'paint', 'steel'] : ['concrete', 'steel', 'wood', 'stone']).includes(q[0]) || q[0] === st.mat), f: (k) => S.commit({ t: 'setStair', id, set: { mat: k }, label: `Stair held by ${MAT.find((q) => q[0] === k)[1].toLowerCase()}` }) }, ...(B.hold === 'strings' ? [] : [pick('Underside', B.under === 'stepped' ? 'stepped' : 'smooth', [['smooth', 'Smooth'], ['stepped', 'Stepped']], (k) => ({ ...B, under: k }), 'Underside'), len('Slab', B.waist ?? 8, 2, 48, (v) => ({ ...B, waist: v }), 'Slab of a stair', 0.5)])]]);
  if (F) { const s = (o) => ({ ...B, finish: { ...F, ...o } }); G.push(['Steps', [pick('Made of', F.mat, MAT, (k) => s({ mat: k }), 'Steps'), len('Tread', F.tread ?? 1.25, 0.5, 6, (v) => s({ tread: v }), 'Tread thickness'), len('Riser', F.riser ?? 0.75, B.hold === 'strings' ? 0 : 0.25, 3, (v) => s({ riser: v }), 'Riser thickness'), ...(F.riser === 0 ? [] : [pick('Risers of', F.front || 'same', [['same', 'The same'], ...MAT], (k) => s({ front: k === 'same' ? undefined : k }), 'Risers')]), len('Nosing', F.nose ?? 1, 0, 3, (v) => s({ nose: v }), 'Nosing'), len('Edge', F.round ?? 0.25, 0, 1.5, (v) => s({ round: v }), 'Rounded edge', 0.0625), len('Shadow gap', F.gap?.h || 0, 0, 2, (v) => s({ gap: v ? { d: 0.5, ...F.gap, h: v } : undefined }), 'Shadow gap')]]); }
  for (const [x, n] of SIDES) {
    const w = B.side?.[x], s = (o) => { const q = { ...w, ...o }; for (const k in o) if (o[k] === undefined) delete q[k]; return { ...B, side: { ...B.side, [x]: q } }; }, t = `${n[0].toUpperCase()}${n.slice(1)} side`; const on = pick('There is one', w ? 'yes' : 'no', YES, (k) => ({ ...B, side: { ...B.side, [x]: k === 'yes' ? { ...(B.side?.[x === 'l' ? 'r' : 'l'] || WALL), on: undefined } : null } }), t);
    G.push([t, !w ? [on] : [on, len('Height', w.up ?? 36, 1, 120, (v) => s({ up: v }), `${t} height`, 0.5), len('Thickness', w.thick ?? 6, 1, 24, (v) => s({ thick: v }), `${t} thickness`, 0.25), len('Height at the foot', w.on ? w.on.up ?? w.up : w.endUp ?? w.up, 1, 120, (v) => (w.on ? s({ on: { ...w.on, up: v } }) : s({ endUp: v })), `${t} at the foot`, 0.5), len('Thickness at the foot', w.thickEnd ?? w.thick ?? 6, 1, 36, (v) => s({ thickEnd: v }), `${t} thickness at the foot`, 0.25), ...(w.on ? [] : [len('Runs past the foot', w.past || 0, 0, 120, (v) => s({ past: v }), `${t} past the foot`, 1)]), pick('Top edge', w.cap || 'flat', [['round', 'Round'], ['soft', 'Soft'], ['flat', 'Square']], (k) => s({ cap: k }), `${t} top`), pick('End', w.end || 'round', [['round', 'Round'], ['soft', 'Soft'], ['square', 'Square']], (k) => s({ end: k }), `${t} end`), pick('Made of', w.mat || 'plaster', MAT, (k) => s({ mat: k }), t), len('Groove', w.groove?.w || 0, 0, 2, (v) => s({ groove: v ? { d: 0.75, at: 1.75, ...w.groove, w: v } : undefined }), `${t} groove`, 0.0625), pick('Lining', w.back?.mat || 'no', [['no', 'None'], ...MAT], (k) => s({ back: k === 'no' ? undefined : { thick: 0.25, ...w.back, mat: k } }), `${t} lining`)]]);
  }
  for (const [x, n] of SIDES) {
    const r = B.rail?.[x], s = (o) => ({ ...B, rail: { ...B.rail, [x]: { ...r, ...o } } }), p = r?.prof || {}, t = `${n[0].toUpperCase()}${n.slice(1)} handrail`, wall = !!B.side?.[x], on = pick('There is one', r ? 'yes' : 'no', YES, (k) => ({ ...B, rail: { ...B.rail, [x]: k === 'yes' ? structuredClone(wall ? HAND : POSTS) : null } }), t);
    G.push([t, !r ? [on] : [on, len('Height', r.up ?? 36, 12, 72, (v) => s({ up: v }), `${t} height`, 0.5), pick('Profile', p.k || 'round', [['round', 'Round'], ['oval', 'Oval'], ['flat', 'Flat'], ...(p.k === 'drawn' ? [['drawn', 'Drawn']] : [])], (k) => s({ prof: { ...p, k, ...(k === 'round' ? { h: p.w } : p.k === 'round' && k === 'flat' ? { w: Math.max(p.w, 2), h: 0.5 } : p.k === 'round' ? { h: +(p.w * 0.7).toFixed(3) } : {}) } }), `${t} profile`), len('Width', p.w ?? 1.5, 0.375, 6, (v) => s({ prof: { ...p, w: v, ...((p.k || 'round') === 'round' ? { h: v } : {}) } }), `${t} width`), ...((p.k || 'round') === 'round' ? [] : [len('Depth', p.h ?? 1.5, 0.25, 8, (v) => s({ prof: { ...p, h: v } }), `${t} depth`)]), pick('Stands on', r.hold || 'brackets', [...(wall ? [['brackets', 'Brackets']] : []), ['posts', 'Posts'], ...(wall ? [['top', 'The wall']] : [])], (k) => s({ hold: k }), t), len('Apart', r.every ?? 36, 4, 96, (v) => s({ every: v }), `${t}: supports`, 1), ...(r.hold === 'top' ? [] : [len('Clear of the wall', r.off ?? 1.5, 0, 6, (v) => s({ off: v }), `${t} clear by`)]), pick('Lower end', r.end || 'straight', [['straight', 'Straight'], ['down', 'Turned down'], ...(wall ? [['wall', 'Into the wall']] : [])], (k) => s({ end: k }), `${t} end`), pick('Made of', r.mat || 'steel', MAT.filter((q) => ['wood', 'steel', 'brass'].includes(q[0])), (k) => s({ mat: k }), t)]]);
  }
  const l = B.light, at = !l ? 'no' : l.l && l.r ? 'both' : l.l ? 'l' : l.r ? 'r' : 'no'; G.push(['Light', [pick('Hidden strip', at, [['no', 'None'], ['both', 'Both sides'], ['l', 'Left'], ['r', 'Right']], (k) => ({ ...B, light: k === 'no' ? null : { w: 0.5, warm: 2700, ...l, l: k !== 'r', r: k !== 'l' } }), 'Light'), ...(l ? [pick('Colour', `${l.warm || 2700}`, [['2700', 'Warm'], ['3000', 'Soft white'], ['4000', 'White'], ...([2700, 3000, 4000].includes(l.warm || 2700) ? [] : [[`${l.warm}`, `${l.warm} K`]])], (k) => ({ ...B, light: { ...l, warm: +k } }), 'Light')] : [])]]);
  return G;
}
// the groups on the card: one open at a time, so it never is a wall of fields
export function groupsOn(card, G) {
  const open = (card.group ??= G[1]?.[0]); return h('div', { class: 'stg' }, ...G.map(([t, L]) => h('section', {}, h('button', { class: 'stg-h', 'aria-expanded': `${open === t}`, 'data-g': t, onclick: () => { card.group = open === t ? '' : t; card.sig = null; card.show(); } }, h('span', {}, t), h('span', { class: 'quiet' }, open === t ? '' : (L[0].pick ? L[0].pick.find((q) => q[0] === L[0].v)?.[1].replace(/^Yes$/, L[1]?.v || 'Yes').replace(/^No$/, 'None') : L[0].v) || '')), open === t ? h('div', { class: 'fs' }, ...L.map((q) => (q.pick ? choice(q) : card.field(q)))) : null)));
}
const choice = (q) => { const i = h('select', { class: 'fi stg-s', 'aria-label': q.l }, ...q.pick.map(([k, t]) => { const o = h('option', { value: k }, t); if (k === q.v) o.selected = true; return o; })); i.addEventListener('keydown', (e) => e.stopPropagation()); i.addEventListener('change', () => q.f(i.value)); return h('label', { class: 'f' }, h('span', { class: 'fl' }, q.l), i); };
