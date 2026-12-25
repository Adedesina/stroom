import { isGrown, kindOf, sizesOf, TALL } from '../trees.js';
import { MADE } from '../loads.js';
import { sizeOk, sizeSay, asRuns, MATS, bendRun, landingRuns } from '../stairs.js';
import { RULES } from '../rules.js';
// the suggestion being looked at: Esc anywhere puts the plan back as it is
let peeking = null; addEventListener('keydown', (e) => { if (e.key === 'Escape' && peeking) peeking(); }, true);
// card.js: what is picked, on a small card beside it: its name, the two to four sizes that matter, what is wrong with it, and what can be done to it.
// "More" opens every other setting there is (the planner's own panel, in the Studio's glass). Each field and button is the planner's own edit.
import { h } from './dom.js';
import { makeGroups, groupsOn } from './stairmake.js';
import { openDetail } from './stairdetail.js';
import { underOffer, heightText, heightSet } from '../stairwalls.js';
import { icon } from './icons.js';
import { fmtIn, parseLength } from '../units.js';
import { centerline, pathLength, wallHs, DEF_T_IN, CELL_IN } from '../walls.js';
import { isCurved } from '../curve.js';
import { isLift } from '../lifts.js';
import { WALL_KINDS } from '../spaces.js';
import { shaped, nameOf } from '../profile.js';
import { numbersOf, waveNumbers, repeatNumbers, UNITS } from '../shapetool.js';
import { wordOf } from '../shapes.js';
import { groundCard } from './garden.js';
import { outsideLength } from '../face.js';
import { isRoof, roofNumbers } from '../rooftool.js';
import { memberOf, nameOf as partName, frameOf, tellOf, checkSay, howFull, larger, CHECK, enough, feetIn, secName, clearOf } from '../structure.js';
import { depthOf } from '../sections.js';
import { atDepth } from '../frametool.js';
import { thickOp, lengthAngleOp, duplicateOp, mirrorOp, alignToWallOp, splitOp, groupOf, what, otherWayOp } from '../edit.js';
const inch = (t) => (/^\s*-?\d+(\.\d+)?\s*$/.test(t) ? parseFloat(t) : parseLength(t)?.inches ?? NaN);
export class Card {
  constructor(s) { this.s = s; this.wide = false; this.key = null; }
  // what the card says. null: nothing to say
  read() {
    const S = this.s.api, st = S.state, A = S.solved, ids = S.ids(), id = ids[0], F = (l, v, f, o = {}) => ({ l, v, f, ...o }), len = (l, v, f, o) => F(l, fmtIn(v), (t) => { const i = inch(t); if (!Number.isFinite(i)) return S.toast('Type a size like 36, 3\'6 or 1.2m'); f(i); }, o), act = (i, t, f, k, on) => ({ i, t, f, k, on });
    const lock = act('lock', ids.every((q) => S.entity(q).lock) ? 'Unlock' : 'Lock', () => S.flag('lock'), 'L', ids.length && ids.every((q) => S.entity(q).lock)), del = act('trash', 'Delete', () => S.del(), '⌫'), copy = act('copy', 'Duplicate', () => S.run(duplicateOp(st, ids)), '⌘D'), mir = act('mirror', 'Mirror', () => S.run(mirrorOp(st, ids, 'x'), false), 'M'), turn = act('rotate', 'Turn', () => S.spin(1), 'R'), hide = act('hide', 'Hide', () => S.flag('hide'), 'H');
    if (!ids.length) return null; if (ids.length > 1) { const g = ids.some((q) => groupOf(st, q)); return { key: `m${ids.length}`, t: `${ids.length} things`, sub: '', fields: [], acts: [copy, mir, turn, act('group', g ? 'Ungroup' : 'Group', () => S.group(!g), '⌘G', g), lock, del] }; }
    const wrong = (k) => A.checks.filter((c) => (c[k] === id || (k === 'stair' && c.with === id)) && (c.kind !== 'code' || S.ui.lens.code) && (c.tag !== 'access' || S.ui.lens.access)).map((c) => ({ t: c.msg, hard: c.level === 'hard', key: c.key }));
    // the drawn size of a house is over its outside: said, and set, beside the length along the middle
    const outer = (x, q, L) => { const o = outsideLength(x, A, q); return o == null || Math.abs(o - L) < 0.1 ? [] : [len('Outside', Math.round(o * 8) / 8, (i) => S.run(lengthAngleOp(x, q, { inches: i - (o - L) }), false), { tip: 'The length of its outside face. Length is along the middle of the wall' })]; };
    if (st.furn[id]) { const p = A.furn.find((q) => q.f.id === id), f = st.furn[id]; if (!p) return null; const tree = isGrown(f) && kindOf(f) !== 'hedge', put = (set, label) => S.commit({ t: 'setFurn', id, type: f.type, set, label }), high = isGrown(f) ? [len('Height', Math.round(sizesOf(p).h * 12), (i) => (i >= TALL[0] && i <= TALL[1] ? put({ tall: i }, `${p.def.name} ${fmtIn(i)} high`) : S.toast('Type a height from 6 in to 150 ft')))] : []; const pl = f.plant ? String(f.plant).split('|')[0] : null; return { key: id, t: p.def.name, sub: pl ? (pl === p.def.name ? '' : pl) : p.room ? p.room.name : 'not in a room', fields: [...(tree ? [len('Crown', p.win, (i) => (i >= 12 && i <= 1800 ? put({ w: i, d: i, x: f.x + (p.draw.w - i / 6) / 2, y: f.y + (p.draw.h - i / 6) / 2 }, `${p.def.name}, crown ${fmtIn(i)} wide`) : S.toast('Type a width from 1 ft to 150 ft')))] : [len('Width', p.win, (i) => S.furnSize(id, 'w', i)), len('Depth', p.din, (i) => S.furnSize(id, 'd', i))]), ...high], bad: wrong('furn'), acts: [...(pl ? [act('tree', 'Its sizes beside a person, its seasons, and in 3D', () => this.s.plantSheet(id))] : []), turn, copy, ...(pl ? [] : [act('wall', 'Back onto the wall', () => S.run(alignToWallOp(st, A, id), false))]), hide, lock, del], f }; }
    if (st.walls[id]) { const w = st.walls[id], L = pathLength(centerline(w)) * CELL_IN, bent = isCurved(w); return { key: id, t: WALL_KINDS[w.kind || 'wall'].name, sub: [bent && 'curved', w.made && MADE[w.made] && `of ${MADE[w.made].say}`].filter(Boolean).join(' · '), fields: [len('Length', Math.round(L * 8) / 8, (i) => S.run(lengthAngleOp(st, id, { inches: i }), false), { off: bent }), ...outer(st, id, L), len('Thickness', w.thick ?? DEF_T_IN, (i) => S.run(thickOp(st, id, i, 'center'), false)), F('Height', heightText(w, fmtIn), (t0) => { const { t, under } = heightSet(t0), v = /slab|^\s*$/.test(t) ? null : inch(t); if (v !== null && !(v >= 6 && v <= 1200)) return S.toast('Type a height like 8\', or clear it to rise to the slab above'); S.commit({ t: 'editWall', id, set: { height: v, under }, carry: false, label: `${v == null ? 'Wall rises to the slab above' : `Wall height ${fmtIn(v)}`}${under ? ', or a stair' : ''}` }); })], acts: [...(w.kind && w.kind !== 'curtain' ? [] : [act('frame', w.bears ? 'It holds weight. Press to take that back' : 'Say that it holds weight', () => S.commit({ t: 'editWall', id, set: { bears: w.bears ? null : true }, carry: false, label: w.bears ? 'Wall not said to hold weight' : 'Wall holds weight' }), '', !!w.bears)]), ...(w.kind ? [] : [act('elevation', 'See it square on', () => this.s.go('elev', id), '2')]), act('split', 'Split', () => S.run(splitOp(st, id)), 'S'), copy, mir, lock, del], h: wallHs(st, w) }; }
    if (st.doors[id]) { const d = st.doors[id], g = A.doors.find((q) => q.id === id); return { key: id, t: d.glass ? 'Glass door' : 'Door', sub: d.width * CELL_IN > 48 ? 'a pair' : '', fields: [len('Width', d.width * CELL_IN, (i) => { if (!(i >= 18 && i <= 480)) return S.toast('Type a width between 18 in and 40 ft'); S.resize('door', id, i / CELL_IN); })], bad: g && !g.valid ? [{ t: 'It runs into a wall. Drag it clear', hard: true }] : wrong('door'), sug: this.clearStair(id, d) || this.lintel(id), acts: [act('flip', 'Swing the other way', () => S.commit({ t: 'setDoor', id, set: { swing: -d.swing } })), act('mirror', 'Hinge on the other side', () => S.commit({ t: 'setDoor', id, set: { hinge: 1 - d.hinge } })), act('elevation', 'See the wall square on', () => this.s.go('elev', id), '2'), copy, lock, del] }; }
    if (st.wins[id]) { const o = st.wins[id], w = st.walls[o.wall], g = (A.wins || []).find((q) => q.id === id), top = S.headMost(o), put = (set, label) => S.commit({ t: 'setWin', id, set, label }); return { key: id, t: o.fill === 'solid' ? 'Solid on a wall' : shaped(o) ? nameOf(o) : o.fill === 'none' ? 'Opening' : 'Window', sub: o.row ? 'one of a row' : '', fields: [len('Width', o.width * CELL_IN, (i) => S.resize('window', id, clampIn(i, 6, 960) / CELL_IN)), len('Sill', o.sill, (i) => put({ sill: clampIn(i, 0, o.head - 6) }, 'Changed a sill')), len('Head', o.head, (i) => put({ head: clampIn(i, o.sill + 6, Math.max(top, o.head)) }, 'Changed a height'))], bad: g && !g.valid ? [{ t: 'It runs into a wall. Drag it clear', hard: true }] : wrong('opening'), sug: this.lintel(id), acts: [act('elevation', 'See the wall square on', () => this.s.go('elev', id), '2'), ...(o.fill === 'solid' ? [] : [act('glazed', o.fill === 'none' ? 'Put glass in' : 'Take the glass out', () => put({ fill: o.fill === 'none' ? null : 'none' }, o.fill === 'none' ? 'Put glass in' : 'Took the glass out'), '', o.fill !== 'none')]), copy, lock, del] }; }
    if (st.stairs?.[id]) { const q = st.stairs[id], put = (k, i, label) => (!sizeOk(k, i) ? S.toast(sizeSay(k)) : S.commit({ t: 'setStair', id, set: S.stairSet(q, k, Math.round(i * 4) / 4), label })), own = q.runs?.some((r) => r.line) && A.stairs.find((x) => x.id === id)?.T; return isLift(q) ? { key: id, t: 'Lift', sub: S.liftText(q), fields: [len('Width', q.width, (i) => put('width', i, 'Lift width')), len('Depth', q.depth, (i) => put('depth', i, 'Lift depth')), len('Door', q.door, (i) => put('door', i, 'Lift door'))], bad: wrong('stair'), acts: [turn, copy, lock, del] } : { key: id, t: 'Stair', sub: q.shape === 'runs' ? `${S.stairText(id)} · ${(q.build?.finish?.mat || MATS[q.mat] || 'Concrete').toLowerCase()}` : S.stairText(id), fields: [len('Width', q.width, (i) => put('width', i, 'Stair width')), len('Tread', own ? Math.round(own * 8) / 8 : q.tread, (i) => put('tread', i, 'Stair tread')), len('Riser at most', q.riser ?? RULES.stairRiser.value, (i) => put('riser', i, 'Stair riser limit')), ...this.runFields(id, q, F, len)], bad: this.fixes(id, wrong('stair')), sug: this.underStair(id), whole: this.whole, acts: [...(q.shape === 'runs' ? [] : asRuns(q, S.rise()) ? [act('stair', 'Draw it as runs, to change each run', () => S.commit({ t: 'setStair', id, set: asRuns(q, S.rise()), label: 'Made a stair editable run by run' }))] : []), ...(q.build ? [act('detail', 'Its section and details', () => openDetail(this.s, id))] : []), act('landing', 'Put in a landing', () => S.pull.land(id)), turn, mir, act('flip', 'Turn the other way', () => (q.shape === 'runs' ? S.run(otherWayOp(st, id), false) : S.commit({ t: 'setStair', id, set: { side: -(q.side || 1) }, label: 'Turned the stair the other way' }))), lock, del] }; }
    if (memberOf(st, id)) return this.member(id, { turn, copy, mir, hide, lock, del, act, len, F }, wrong('member'));
    if (st.shapes?.[id]?.ground) return groundCard(S, id, st.shapes[id], { copy, hide, lock, del, inch, wide: this.wide });
    if (st.shapes?.[id]) return this.shape(id, st.shapes[id], { turn, copy, mir, hide, lock, del, act }, wrong('shape')); return null;
  }
  // a column, a beam, a row of joists or a lintel: its sizes, what holds it and what it holds, and how hard it works. Numbers, never a verdict: an engineer has to check it
  member(id, a, bad) {
    const S = this.s.api, st = S.state, el = memberOf(st, id), r = S.work().of(id), f = frameOf(st), l = f.of(id)[0], c = f.col(id), set = (k, label) => S.commit({ t: 'setMember', id, set: k, label }), F = [a.len('Depth', depthOf(el.sec), (i) => set({ sec: atDepth(el.sec, i) }, 'Changed a depth'))], use = [];
    if (el.at) F.push(a.F('Height', el.h == null ? 'finds its top' : fmtIn(el.h), (t) => { const v = /top|^\s*$/.test(t) ? null : inch(t); if (v !== null && !(v >= 6)) return S.toast('Type a height, or clear it to let it find its top'); set({ h: v }, 'Column height'); }));
    if (el.role === 'beam' || el.role === 'joist') { F.push(a.F('Length', fmtIn(Math.round(l.L * 8) / 8), () => {}, { off: true })); if (el.row) F.push(a.len('Apart', el.row.s, (i) => (i >= 4 && i <= 240 ? set({ row: { ...el.row, s: i } }, `Joists ${fmtIn(i)} apart`) : S.toast('Joists can be 4 in to 20 ft apart')))); [0, 1].forEach((e) => { if (this.wide || el.over?.[e]) F.push(a.len(e ? 'Past its end' : 'Past its start', el.over?.[e] || 0, (i) => { const o = [...(el.over || [0, 0])]; o[e] = Math.max(0, i); set({ over: o.some((x) => x) ? o : null }, 'Changed how far it sticks out'); })); }); if (this.wide || el.top != null) F.push(a.F('Top', el.top == null ? 'at the ceiling' : fmtIn(el.top), (t) => { const v = /ceil|^\s*$/.test(t) ? null : inch(t); set({ top: Number.isFinite(v) ? v : null, drop: null }, 'Height of a beam'); })); }
    if (el.role === 'lintel') F.push(a.len('Rests on', el.seat ?? 3, (i) => set({ seat: clampIn(i, 0.5, 48) }, 'How far a lintel rests on the wall')));
    if (r?.say) use.push(h('p', {}, `Not worked out: ${r.say}`)); for (const q of r?.checks || []) use.push(h('span', { 'data-check': q.k }, CHECK[q.k]), h('b', { class: q.use > 1 ? 'over' : '', 'data-use': q.use.toFixed(4) }, howFull(q)), ...(this.wide || q.use > 1 ? [h('p', {}, checkSay(st, q))] : []));
    for (const t of [...tellOf(st, id), ...(this.wide || !(r?.checks || []).length ? r?.tells || [] : [])]) use.push(h('p', {}, t)); if (r?.checks?.length) use.push(h('p', {}, 'Of its limit, by the loads Stroom can count. An engineer has to check it'));
    let sug = null; if (larger(r)) { const key = `${S.ui.rev}|${id}`; if (this.enKey !== key) { this.enKey = key; this.en = enough(st, id, { above: S.above_(), air: S.air_() }); } if (this.en) sug = { t: `Make it ${secName(this.en)}`, op: { t: 'setMember', id, set: { sec: this.en }, label: `Made it ${secName(this.en)}` } }; }
    return { key: id, t: partName(st, id), sub: `${secName(el.sec)}${el.sec.wet ? ' · gets wet' : ''}${el.bears === false ? ' · only for show' : ''}`, fields: F, own: true, bad, sug, use, acts: [...(el.role === 'lintel' ? [] : [...(el.at ? [a.turn] : []), a.copy, a.mir]), a.hide, a.lock, a.del] };
  }
  // the lintel that is offered for an opening in a wall that holds weight: shown as a ghost, put in by a tap
  lintel(id) { const S = this.s.api, key = `${S.ui.rev}|${id}`; if (this.liKey === key) return this.li; this.liKey = key; const q = S.offerLintel(id); return (this.li = q ? { t: `Put a lintel over it: ${secName(q.el.sec)}`, op: { t: 'addMember', kind: 'beam', id: S.rid2('be'), el: q.el, label: 'Put in a lintel' } } : null); }
  // a shape: the numbers that matter here, all of them behind Every setting. Each can be typed, or its name dragged left and right
  shape(id, sh, a, bad) {
    const S = this.s.api, T = S.shapes, N = [...(isRoof(sh) ? roofNumbers(sh) : numbersOf(sh, T.sec)), ...(this.wide || sh.wave ? waveNumbers(sh).map((q) => ({ ...q, l: { amp: 'Wave depth', phase: 'Wave shift' }[q.k] || q.l })) : []), ...(this.wide || sh.repeat ? repeatNumbers(sh, sh.repeat?.about ? 'round' : T.dir ?? 2) : [])], put = (q, v) => ({ t: 'setShape', id, set: q.set(v), label: `${q.l} ${UNITS[q.u].say(v)}` }), first = new Set(['h', 'pitch', 'over', 'rake', 'angle', 'rise', 'wide', 'deep', 'radius', 'size', 'n']), clash = (q) => (q.l === 'Turn' && sh.make === 'loft' ? 'Turned' : q.l);
    const fields = N.filter((q) => this.wide || first.has(q.k)).slice(0, this.wide ? 40 : 6).map((q) => ({ l: clash(q), v: UNITS[q.u].say(q.v), f: (t) => { const v = UNITS[q.u].read(t); if (!Number.isFinite(v)) return S.toast(q.u === 'len' ? 'Type a size like 36, 3\'6 or 1.2m' : 'Type a number'); if (v < q.min - 1e-6 && q.min >= 0) return S.toast(`${q.l} cannot be less than ${UNITS[q.u].say(q.min)}`); S.commit(put(q, v)); }, pull: { v: q.v, step: q.u === 'len' ? Math.max(1, q.step) : q.step, min: q.min, max: q.max, say: UNITS[q.u].say, op: (v) => put(q, v) } }));
    const how = sh.slope ? 'sloped' : { extrude: 'pulled', loft: `loft of ${(sh.sections?.length || 0) + 1} outlines`, sweep: 'swept', revolve: 'turned' }[sh.make], word = wordOf(sh), nm = (sh.name || word)[0].toUpperCase() + (sh.name || word).slice(1);
    return { key: id, t: nm, sub: `${how}${sh.join ? ', joined' : ''}`, fields: [...(this.wide ? [{ l: 'Name', v: sh.name || '', f: (t) => S.commit({ t: 'setShape', id, set: { name: t.trim().slice(0, 40) || null }, label: 'Named a shape' }) }] : []), ...fields], own: true, bad, acts: [a.turn, a.copy, a.mir, a.hide, a.lock, a.del] };
  }
  // A stair drawn run by run: how many risers each run has (the last takes what is left) and how deep each landing is
  // (a deeper landing moves the runs after it on, the way they leave it)
  runFields(id, q, F, len) {
    if (q.shape !== 'runs') return []; const S = this.s.api, pl = (S.A.stairs || []).find((x) => x.id === id); if (!pl) return [];
    const out = [], last = q.runs.length - 1, put = (runs, label) => S.commit({ t: 'setStair', id, set: { runs }, label });
    pl.frames.forEach((f, k) => {
      out.push(F(`Run ${k + 1} risers`, String(f.n), (t) => {
        const n = Math.round(+t); if (!(n >= 2)) return S.toast('Type a whole number of risers, 2 or more'); { const on = [k, k - 1].find((j) => q.runs[j]?.line && pl.landings.some((x) => x.run === j && x.flow)); if (on != null) return S.pull.cut(id, on, { riser: pl.frames[on].i0 + (on === k ? n : pl.flights[on] + f.n - n) }, `Run ${k + 1} of a stair with ${n} risers`); } const runs = q.runs.map((r, j) => ({ ...r, n: pl.flights[j] }));
        if (k === last && last > 0) runs[k - 1].n = Math.max(2, runs[k - 1].n - (n - f.n)); runs[k].n = n;
        if (runs.slice(0, -1).reduce((a, r) => a + r.n, 0) + 2 > pl.n && k !== last) return S.toast(`That leaves the last run fewer than 2 of the ${pl.n} risers`);
        put(runs, `Run ${k + 1} of a stair: ${n} risers`);
      }, { off: last === 0 }));
      if (!f.line) { const deg = Math.round(f.c * f.L * 180 / Math.PI * 10) / 10;
      out.push(F(`Run ${k + 1} turns`, deg ? `${Math.abs(deg)}° ${deg > 0 ? 'right' : 'left'}` : 'straight', (t) => {
        const m = String(t).trim().toLowerCase(), v = parseFloat(m.replace(/[^0-9.+-]/g, '')), dir = /l/.test(m) ? -1 : 1;
        if (/^s/.test(m) || v === 0) return put(bendRun(q, f, k, 0), `Run ${k + 1} of a stair made straight`);
        if (!(Math.abs(v) > 0 && Math.abs(v) < 345)) return S.toast('Type how far the run turns, like 90 right or 180 left (under 345°)');
        put(bendRun(q, f, k, dir * Math.sign(v) * Math.abs(v) * Math.PI / 180 / f.L), `Run ${k + 1} of a stair turns ${Math.abs(v)}°`);
      })); }
      const l = pl.landings.find((x) => x.run === k); if (!l) return;
      out.push(len(`Landing ${k + 1} depth`, Math.round(l.depth * 8) / 8, (i) => {
        if (!(i >= 12 && i <= 600)) return S.toast('Type a depth from 1 ft to 50 ft'); const least = l.turn ? (f.half ? f.half.l(1) + f.half.r(1) : q.width / 6) * 6 : 0; if (i < least - 0.01) return S.toast(`A landing that turns is as deep as the stair is wide at least: ${fmtIn(Math.round(least * 8) / 8)}`);
        if (l.flow && q.runs[k].line) return S.pull.cut(id, k, { D: i / 6 }, `Landing ${k + 1} of a stair ${Math.round(i)} in deep`); put(landingRuns(q, pl, k, i), `Landing ${k + 1} of a stair ${Math.round(i)} in deep`);
      }));
    });
    if (!q.build && q.rail && (q.rail.l || q.rail.r)) out.push(len('Railing height', q.rail.h ?? 36, (i) => { if (!(i >= 24 && i <= 72)) return S.toast('Type a railing height from 2 ft to 6 ft'); S.commit({ t: 'setStair', id, set: { rail: { ...q.rail, h: Math.round(i * 4) / 4 } }, label: `Railing ${Math.round(i)} in high` }); }));
    return out;
  }
  // what the code speaks against in a stair, each with what would put it right, if something does (stairpull.js, offers), and all of it at once
  fixes(id, bad) {
    const S = this.s.api, at = `stair:${id}:`, keys = bad.filter((b) => b.key?.startsWith(at)).map((b) => b.key.slice(at.length)), v = keys.length ? S.pull.offers(id, keys, () => { this.sig = null; this.show(); }) : null; this.whole = null; if (!v) return bad;
    const n = v.all?.n || 0, left = v.all ? v.all.left.length : n; if (v.all && n - left > 1) this.whole = { t: left ? `Fix ${n - left} of the ${n}` : `Fix all ${n}`, tip: v.all.t.join(' · '), op: v.all.op }; return bad.map((b) => ({ ...b, fix: b.key && v.each[b.key.slice(at.length)] }));
  }
  // A wall that stands in a stair can end under it instead (stairwalls.js). Offered where there is room for it, made only by a tap
  underStair(id) {
    const S = this.s.api, A = S.A, k = `stair:${id}:wall`, key = `${S.ui.rev}|${id}`; if (this.wallKey === key) return this.wallSug; this.wallKey = key; this.wallSug = null; if (!A?.checks.some((c) => c.key === k)) return null;
    return (this.wallSug = underOffer(S.state, A.geo, (A.stairs || []).find((x) => x.id === id)));
  }
  // A door flagged for swinging over a stair: the first of its other three ways to hang that clears the stair and adds no other
  // fault, tried on a copy of the plan. Offered as a ghost on the card, made only by a tap; nothing is offered if none clears it.
  clearStair(id, d) {
    const S = this.s.api, A = S.A, key = `${S.ui.rev}|${id}|${d.swing}|${d.hinge}`; if (this.sugKey === key) return this.sug; this.sugKey = key; this.sug = null;
    const on = (B) => B.checks.some((c) => c.door === id && c.stair), geo = (B) => B.checks.filter((c) => c.kind === 'geometry'), hard = (B) => geo(B).filter((c) => c.level === 'hard').length;
    if (!A || !on(A)) return null;
    for (const [set, t] of [[{ swing: -d.swing }, 'Swing it the other way'], [{ hinge: 1 - d.hinge }, 'Hinge it on the other side'], [{ swing: -d.swing, hinge: 1 - d.hinge }, 'Swing and hinge it the other way']]) {
      const op = { t: 'setDoor', id, set, label: `${t}, clear of the stair` }, B = S.after(op), g = B.doors.find((x) => x.id === id);
      if (g?.valid && !on(B) && hard(B) <= hard(A) && geo(B).length < geo(A).length) return (this.sug = { t, op });
    }
    return null;
  }
  field(q) {
    const i = h('input', { class: 'fi', value: q.v, 'aria-label': q.l, readonly: !!q.off, spellcheck: 'false', autocomplete: 'off' }); i.addEventListener('focus', () => i.select()); i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = q.v; i.blur(); } }); i.addEventListener('change', () => { if (i.value !== q.v) q.f(i.value); this.sig = null; this.show(); }); const l = h('span', { class: `fl${q.pull ? ' pull' : ''}` }, q.l); if (q.pull) this.pulls(l, i, q); return h('label', { class: 'f' }, l, i);
  }
  // a name dragged left and right turns its number, tried as it goes and kept when it is let go
  pulls(l, i, q) {
    const S = this.s.api, p = q.pull; let x0 = null, v = p.v, op = null, moved = false; l.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); x0 = e.clientX; v = p.v; op = null; moved = false; l.setPointerCapture(e.pointerId); this.held = true; });
    l.addEventListener('pointermove', (e) => { if (x0 == null) return; const d = e.clientX - x0; if (Math.abs(d) > 3) moved = true; if (!moved) return; v = clampIn(Math.round((p.v + d * p.step * (e.shiftKey ? 0.2 : 1)) / p.step) * p.step, p.min, p.max); const o = p.op(v); if (!(p.try || S.tryOp)(o)) { op = o; i.value = p.say(v); } });
    const end = (keep) => { if (x0 == null) return; x0 = null; this.held = false; S.drop3(); if (keep && op) S.commit(op); this.sig = null; this.show(); }; l.addEventListener('pointerup', () => end(true)); l.addEventListener('pointercancel', () => end(false)); l.addEventListener('click', (e) => { if (moved) e.preventDefault(); });
  }
  grow(v) { this.wide = v; this.sig = null; this.show(); this.s.stood(); }
  show() {
    if (this.held) return; const s = this.s, S = s.api, el = s.ctx, room = !S.ui.selSet.size && S.ui.roomPt; if (s.solo || s.mode === 'elev' || S.placing || !S.solved) { el.hidden = true; this.sig = null; return this.put(null); }
    if (room) { this.wide = false; this.key = 'room'; el.hidden = !s.bodies.more.innerHTML; const sig = `room|${s.bodies.more.innerHTML.length}`; if (this.sig !== sig || !el.contains(s.bodies.more)) { this.sig = sig; this.put([s.bodies.more]); el.classList.add('full'); el.classList.remove('more'); } return; }
    const q = this.read(); if (!q) { el.hidden = true; this.key = null; this.sig = null; this.wide = false; return this.put(null); } if (this.key !== q.key) { this.key = q.key; this.wide = false; } el.hidden = false;
    if (this.wide && ids1(S)?.build) { q.own = true; q.groups = makeGroups(S, q.key, ids1(S), q.fields); }
    const sig = JSON.stringify([q.key, q.t, q.sub, this.group, q.groups?.map((g) => g[1].map((f) => f.v)), q.kinds?.on, q.plants?.map((p) => [p.name, p.n, p.typed, p.tip, p.under]), q.lines?.map((l) => l.t), q.fields.map((f) => f.v), q.bad?.map((b) => [b.t, b.hard, b.fix?.t]), q.sug?.t, q.whole?.t, q.use?.map((e) => e.textContent), q.acts.map((a) => [a.i, a.t, a.on]), this.wide]); if (sig === this.sig) return; if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && this.wide) { this.sig = sig; return; } this.sig = sig; el.classList.remove('full'); el.classList.toggle('more', this.wide);
    const all = q.bad || [], bad = all.slice(0, 3), rest = all.length - bad.length; this.put([h('div', { class: 'ins' }, h('h3', {}, q.t, q.sub ? h('small', { class: 'quiet' }, q.sub) : null), q.kinds ? h('div', { class: 'picks seg', role: 'radiogroup', 'aria-label': 'What it is' }, ...q.kinds.L.map(([k, t]) => h('button', { class: 'tx', role: 'radio', 'data-kind': k, 'aria-checked': `${k === q.kinds.on}`, onclick: () => q.kinds.f(k) }, t))) : null, q.plants?.length ? h('div', { class: 'beds' }, ...q.plants.map((p) => h('div', { class: 'bk', 'data-kind': p.id }, h('input', { class: 'fi', value: `${p.n}`, 'aria-label': `How many ${p.name}`, inputmode: 'numeric', spellcheck: 'false', autocomplete: 'off', onfocus: (e) => e.target.select(), onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = p.n; e.target.blur(); } }, onchange: (e) => { const v = e.target.value; e.target.value = p.n; p.set(v); } }), h('span', { class: `bn${p.bad ? ' bad' : ''}`, title: p.name }, h('b', {}, p.name), h('small', {}, p.tip, h('button', { class: 'un', 'aria-pressed': `${p.under}`, onclick: p.below }, 'under the rest'))), h('button', { class: 'b sm', html: icon('close', { size: 16 }), 'aria-label': `Take ${p.name} out`, 'data-tip': 'Take it out', onclick: p.out })))) : null, ...(q.lines || []).map((l) => h('p', { class: 'know' }, l.l ? h('b', {}, l.l) : null, l.ids ? h('button', { class: 'lnk', onclick: () => S.select(l.ids) }, l.t) : h('span', {}, l.t))), ...bad.map((b) => h('p', { class: `fault-t${b.hard ? '' : ' soft'}` }, h('i', { class: 'hz' }), h('span', {}, b.t), b.fix ? this.ghost({ t: 'Fix', op: b.fix.op, tip: b.fix.t, bare: true }) : null)), rest ? h('p', { class: 'quiet' }, `And ${rest} more, under Check`) : null, q.sug ? this.ghost(q.sug) : null, q.whole ? this.ghost({ ...q.whole, bare: true }) : null, q.groups ? groupsOn(this, q.groups) : this.wide && !q.own ? null : h('div', { class: 'fs' }, ...q.fields.map((f) => this.field(f))), q.use?.length ? h('div', { class: 'works' }, ...q.use) : null, this.wide && !q.own ? h('div', { class: 'old more-b' }, s.bodies.more) : null, h('div', { class: 'acts' }, ...q.acts.map((a) => h('button', { class: 'b sm', html: icon(a.i, { size: 20 }), 'data-tip': a.t, 'data-key': a.k || '', 'data-act': a.i, 'aria-label': a.t, 'aria-pressed': a.on == null ? null : `${!!a.on}`, onclick: () => a.f() })), h('span', { class: 'sp' }), h('button', { class: 'b sm', id: 'sMoreSet', html: icon(this.wide ? 'close' : 'tune', { size: 20 }), 'data-tip': this.wide ? 'Fewer settings' : 'Every setting', 'aria-label': this.wide ? 'Fewer settings' : 'Every setting', onclick: () => this.grow(!this.wide) })))]);
  }
  // the suggestion: pointing at it (or tabbing to it) shows the plan as it would be; a tap makes it, one step that undo takes back; Esc or moving off leaves it
  ghost(g) {
    const S = this.s.api, off = () => { if (peeking) { peeking = null; S.drop(); } }, on = () => { peeking = off; S.previewOp(g.op); };
    return h('button', { class: 'b sm sug', 'data-sug': '1', 'data-tip': g.tip || 'Point to see it, tap to make it', onpointerenter: on, onfocus: on, onpointerleave: off, onblur: off, onclick: () => { off(); S.commit(g.op); } }, h('span', {}, g.bare ? g.t : `Try: ${g.t}`));
  }
  put(L) { const s = this.s, m = s.bodies.more; if (!L || !L.some((e) => e === m || e.contains(m))) if (m.parentElement !== s.store) s.store.append(m); const keep = [...s.ctx.children].filter((c) => c.classList.contains('gl-bg') || c.classList.contains('gl-rim')); s.ctx.replaceChildren(...keep, ...(L || [])); s.ctx.classList.toggle('old', !!L && L[0] === m); }
}
const ids1 = (S) => { const L = S.ids(); return L.length === 1 ? S.state.stairs?.[L[0]] : null; };
const clampIn = (v, a, b) => Math.max(a, Math.min(b, v));
