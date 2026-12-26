import { gridOfWall, gridOfFloor, drawnFloor } from '../gridwalls.js';
import { floorOp } from '../gridtool.js';
import { MADE } from '../loads.js';
import { sizeOk, sizeSay, asRuns, MATS, bendRun } from '../stairs.js';
import { RULES } from '../rules.js';
// the suggestion being looked at: Esc anywhere puts the plan back as it is
let peeking = null; addEventListener('keydown', (e) => { if (e.key === 'Escape' && peeking) peeking(); }, true);
// card.js: what is picked, on a small card beside it: its name, the two to four sizes that matter, what is wrong with it, and what can be done to it.
// "More" opens every other setting there is (the planner's own panel, in the Studio's glass). Each field and button is the planner's own edit.
import { h } from './dom.js';
import { icon } from './icons.js';
import { fmtIn, parseLength } from '../units.js';
import { centerline, pathLength, wallHs, DEF_T_IN, CELL_IN } from '../walls.js';
import { isCurved } from '../curve.js';
import { isLift } from '../lifts.js';
import { isEsc } from '../escalator.js';
import { GARAGE } from '../garage.js';
import { WALL_KINDS } from '../spaces.js';
import { shaped, nameOf } from '../profile.js';
import { numbersOf, waveNumbers, repeatNumbers, UNITS } from '../shapetool.js';
import { wordOf } from '../shapes.js';
import { outsideLength } from '../face.js';
import { isRoof, roofNumbers } from '../rooftool.js';
import { memberOf, hasFrame, endWord, nameOf as partName, frameOf, tellOf, checkSay, howFull, larger, CHECK, enough, feetIn, secName, clearOf } from '../structure.js';
import { depthOf } from '../sections.js';
import { placesOf, whoRests } from '../underbeam.js';
import { atDepth } from '../frametool.js';
import { thickOp, lengthAngleOp, duplicateOp, mirrorOp, alignToWallOp, splitOp, groupOf, what } from '../edit.js';
const inch = (t) => (/^\s*-?\d+(\.\d+)?\s*$/.test(t) ? parseFloat(t) : parseLength(t)?.inches ?? NaN);
export class Card {
  constructor(s) { this.s = s; this.wide = false; this.key = null; }
  // what the card says. null: nothing to say
  read() {
    const S = this.s.api, st = S.state, A = S.solved, ids = S.ids(), id = ids[0], F = (l, v, f, o = {}) => ({ l, v, f, ...o }), len = (l, v, f, o) => F(l, fmtIn(v), (t) => { const i = inch(t); if (!Number.isFinite(i)) return S.toast('Type a size like 36, 3\'6 or 1.2m'); f(i); }, o), act = (i, t, f, k, on) => ({ i, t, f, k, on });
    const lock = act('lock', ids.every((q) => S.entity(q).lock) ? 'Unlock' : 'Lock', () => S.flag('lock'), 'L', ids.length && ids.every((q) => S.entity(q).lock)), del = act('trash', 'Delete', () => S.del(), '⌫'), copy = act('copy', 'Duplicate', () => S.run(duplicateOp(st, ids)), '⌘D'), mir = act('mirror', 'Mirror', () => S.run(mirrorOp(st, ids, 'x'), false), 'M'), turn = act('rotate', 'Turn', () => S.spin(1), 'R'), hide = act('hide', 'Hide', () => S.flag('hide'), 'H');
    if (!ids.length) return null; if (ids.length > 1) { const g = ids.some((q) => groupOf(st, q)); return { key: `m${ids.length}`, t: `${ids.length} things`, sub: '', fields: [], acts: [copy, mir, turn, act('group', g ? 'Ungroup' : 'Group', () => S.group(!g), '⌘G', g), lock, del] }; }
    const wrong = (k) => A.checks.filter((c) => c[k] === id && (c.kind !== 'code' || S.ui.lens.code) && (c.tag !== 'access' || S.ui.lens.access)).map((c) => ({ t: c.msg, hard: c.level === 'hard' }));
    // the drawn size of a house is over its outside: said, and set, beside the length along the middle
    const outer = (x, q, L) => { const o = outsideLength(x, A, q); return o == null || Math.abs(o - L) < 0.1 ? [] : [len('Outside', Math.round(o * 8) / 8, (i) => S.run(lengthAngleOp(x, q, { inches: i - (o - L) }), false), { tip: 'The length of its outside face. Length is along the middle of the wall' })]; };
    if (st.furn[id]) { const p = A.furn.find((q) => q.f.id === id), f = st.furn[id]; if (!p) return null; return { key: id, t: p.def.name, sub: p.room ? p.room.name : 'not in a room', fields: [len('Width', p.win, (i) => S.furnSize(id, 'w', i)), len('Depth', p.din, (i) => S.furnSize(id, 'd', i))], bad: wrong('furn'), acts: [turn, copy, act('wall', 'Back onto the wall', () => S.run(alignToWallOp(st, A, id), false)), hide, lock, del], f }; }
    if (st.walls[id]) { const w = st.walls[id], L = pathLength(centerline(w)) * CELL_IN, bent = isCurved(w); return { key: id, t: WALL_KINDS[w.kind || 'wall'].name, sub: [bent && 'curved', w.made && MADE[w.made] && `of ${MADE[w.made].say}`].filter(Boolean).join(' · '), ...this.holds(id), fields: [len('Length', Math.round(L * 8) / 8, (i) => S.run(lengthAngleOp(st, id, { inches: i }), false), { off: bent }), ...outer(st, id, L), len('Thickness', w.thick ?? DEF_T_IN, (i) => S.run(thickOp(st, id, i, 'center'), false)), F('Height', w.height == null ? 'to the slab' : fmtIn(w.height), (t) => { const v = /slab|^\s*$/.test(t) ? null : inch(t); if (v !== null && !(v >= 6 && v <= 1200)) return S.toast('Type a height like 8\', or clear it to rise to the slab above'); S.commit({ t: 'editWall', id, set: { height: v }, carry: false, label: v == null ? 'Wall rises to the slab above' : `Wall height ${fmtIn(v)}` }); })], acts: [...(w.kind && w.kind !== 'curtain' ? [] : [act('frame', w.bears ? 'It holds weight. Press to take that back' : 'Say that it holds weight', () => S.commit({ t: 'editWall', id, set: { bears: w.bears ? null : true }, carry: false, label: w.bears ? 'Wall not said to hold weight' : 'Wall holds weight' }), '', !!w.bears)]), ...(w.kind ? [] : [...(st.grids ? [act('grid', gridOfWall(st, w) ? 'It follows the grid. Press to let it stay' : 'Let it follow the grid', () => { const all = Object.values(st.grids).find((g) => g.walls), on = gridOfWall(st, w); S.commit({ t: 'editWall', id, set: { follow: on ? (all ? false : null) : all ? null : Object.keys(st.grids)[0] }, carry: false, label: on ? 'A wall stays where it is' : 'A wall follows the grid' }); }, '', !!gridOfWall(st, w))] : []), act('elevation', 'See it square on', () => this.s.go('elev', id), '2')]), act('split', 'Split', () => S.run(splitOp(st, id)), 'S'), copy, mir, lock, del], h: wallHs(st, w) }; }
    if (st.doors[id]) { const d = st.doors[id], g = A.doors.find((q) => q.id === id); if (d.up) return { key: id, t: 'Garage door', sub: GARAGE[d.up].toLowerCase(), fields: [len('Width', d.width * CELL_IN, (i) => { if (!(i >= 60 && i <= 480)) return S.toast('Type a width between 5 ft and 40 ft'); S.resize('door', id, i / CELL_IN); }), len('Height', d.head, (i) => { const top = S.headMost({ ...d, sill: 0 }); if (!(i >= 60 && i <= top)) return S.toast(`Type a height between 5 ft and ${fmtIn(top)}, the top of its wall`); S.commit({ t: 'setDoor', id, set: { head: i }, label: `Garage door height ${fmtIn(i)}` }); })], bad: g && !g.valid ? [{ t: 'It runs into a wall. Drag it clear', hard: true }] : wrong('door'), acts: [act('garage', 'Pick how it opens', () => this.s.use('opening', true)), act('flip', 'Open into the other side', () => S.commit({ t: 'setDoor', id, set: { swing: -d.swing } })), act('elevation', 'See the wall square on', () => this.s.go('elev', id), '2'), copy, lock, del] };
      return { key: id, t: d.glass ? 'Glass door' : 'Door', sub: d.width * CELL_IN > 48 ? 'a pair' : '', fields: [len('Width', d.width * CELL_IN, (i) => { if (!(i >= 18 && i <= 480)) return S.toast('Type a width between 18 in and 40 ft'); S.resize('door', id, i / CELL_IN); })], bad: g && !g.valid ? [{ t: 'It runs into a wall. Drag it clear', hard: true }] : wrong('door'), sug: this.clearStair(id, d) || this.lintel(id), acts: [act('flip', 'Swing the other way', () => S.commit({ t: 'setDoor', id, set: { swing: -d.swing } })), act('mirror', 'Hinge on the other side', () => S.commit({ t: 'setDoor', id, set: { hinge: 1 - d.hinge } })), act('elevation', 'See the wall square on', () => this.s.go('elev', id), '2'), copy, lock, del] }; }
    if (st.wins[id]) { const o = st.wins[id], w = st.walls[o.wall], g = (A.wins || []).find((q) => q.id === id), top = S.headMost(o), put = (set, label) => S.commit({ t: 'setWin', id, set, label }); return { key: id, t: o.fill === 'solid' ? 'Solid on a wall' : shaped(o) ? nameOf(o) : o.fill === 'none' ? 'Opening' : 'Window', sub: o.row ? 'one of a row' : '', fields: [len('Width', o.width * CELL_IN, (i) => S.resize('window', id, clampIn(i, 6, 960) / CELL_IN)), len('Sill', o.sill, (i) => put({ sill: clampIn(i, 0, o.head - 6) }, 'Changed a sill')), len('Head', o.head, (i) => put({ head: clampIn(i, o.sill + 6, Math.max(top, o.head)) }, 'Changed a height'))], bad: g && !g.valid ? [{ t: 'It runs into a wall. Drag it clear', hard: true }] : wrong('opening'), sug: this.lintel(id), acts: [act('elevation', 'See the wall square on', () => this.s.go('elev', id), '2'), ...(o.fill === 'solid' ? [] : [act('glazed', o.fill === 'none' ? 'Put glass in' : 'Take the glass out', () => put({ fill: o.fill === 'none' ? null : 'none' }, o.fill === 'none' ? 'Put glass in' : 'Took the glass out'), '', o.fill !== 'none')]), copy, lock, del] }; }
    if (st.stairs?.[id]) { const q = st.stairs[id], put = (k, i, label) => (!sizeOk(k, i) ? S.toast(sizeSay(k)) : S.commit({ t: 'setStair', id, set: { [k]: Math.round(i * 4) / 4 }, label })); if (isEsc(q)) return { key: id, t: 'Escalator', sub: S.escText(id), fields: [], bad: wrong('stair'), acts: [act('lift', 'Step width, slope and direction', () => this.s.use('lifts', true)), act('flip', q.run === 'down' ? 'Run it up' : 'Run it down', () => { const run = q.run === 'down' ? 'up' : 'down'; S.commit({ t: 'setStair', id, set: { run }, label: `Escalator runs ${run}` }); }), turn, copy, lock, del] }; return isLift(q) ? { key: id, t: 'Lift', sub: S.liftText(q), fields: [len('Width', q.width, (i) => put('width', i, 'Lift width')), len('Depth', q.depth, (i) => put('depth', i, 'Lift depth')), len('Door', q.door, (i) => put('door', i, 'Lift door'))], bad: wrong('stair'), acts: [act('lift', q.drive ? 'How it is driven' : 'Pick how it is driven', () => this.s.use('lifts', true)), ...(q.host ? [act('flip', 'Other side of the wall', () => S.spin(1), 'R')] : [turn]), copy, lock, del] } : { key: id, t: 'Stair', sub: q.shape === 'runs' ? `${S.stairText(id)} · ${(MATS[q.mat] || 'Concrete').toLowerCase()}` : S.stairText(id), fields: [len('Width', q.width, (i) => put('width', i, 'Stair width')), len('Tread', q.tread, (i) => put('tread', i, 'Stair tread')), len('Riser at most', q.riser ?? RULES.stairRiser.value, (i) => put('riser', i, 'Stair riser limit')), ...this.runFields(id, q, F, len)], bad: wrong('stair'), acts: [...(q.shape === 'runs' ? [] : asRuns(q, S.rise()) ? [act('stair', 'Draw it as runs, to change each run', () => S.commit({ t: 'setStair', id, set: asRuns(q, S.rise()), label: 'Made a stair editable run by run' }))] : []), turn, mir, act('flip', 'Turn the other way', () => S.commit({ t: 'setStair', id, set: { side: -(q.side || 1) }, label: 'Turned the stair the other way' })), lock, del] }; }
    if (memberOf(st, id)) return this.member(id, { turn, copy, mir, hide, lock, del, act, len, F }, wrong('member'));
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
    const low = el.at ? null : placesOf(S.work(), id)[0]; if (low?.worst && (low.worst.use > 1 || this.wide)) { use.push(h('p', { class: 'under' }, 'The wall under it'), ...this.under(low, !r?.checks?.length)); sug = [sug, ...(this.help(low, true) || [])].filter(Boolean); }
    // how many studs stand side by side under it, at each wall of studs it rests on
    if (el.role === 'beam') { const P = placesOf(S.work(), id).filter((q) => q.can > 1); P.sort((x, y) => x.p.x - y.p.x).forEach((q, i) => { if (!(this.wide || el.studs?.[q.end])) return; const at = q.end === 'a' ? `${endWord(q.line, 0)} end` : q.end === 'b' ? `${endWord(q.line, 1)} end` : `wall ${i + 1}`; F.push(a.F(`Studs, ${at}`, String(q.put || 1), (t) => { const n = Math.round(+t); if (!(n >= 1 && n <= q.can)) return S.toast(`1 to ${q.can} studs stand under a beam this wide`); const { [q.end]: _, ...rest } = el.studs || {}, studs = n > 1 ? { ...rest, [q.end]: n } : rest; set({ studs: Object.keys(studs).length ? studs : null }, 'Changed the studs under a beam'); }, { tip: 'How many stand side by side in the wall, right under the beam' })); }); }
    return { key: id, t: partName(st, id), sub: `${secName(el.sec)}${el.sec.wet ? ' · gets wet' : ''}${el.bears === false ? ' · only for show' : ''}`, fields: F, own: true, bad, sug, use, acts: [...(el.role === 'lintel' ? [] : [...(el.at ? [a.turn] : []), a.copy, a.mir]), a.hide, a.lock, a.del] };
  }
  // what rests on a wall, how hard the hardest worked place of it works, and what would help there
  holds(id) {
    const S = this.s.api, q = hasFrame(S.state) && S.work()?.under.get(id)?.spots[0]; if (!q) return {}; const use = [h('p', {}, `Under ${whoRests(S.state, q)}${q.lb ? `, which with the wall itself puts ${Math.round(q.lb).toLocaleString('en-US')} lb on it` : ''}`), ...this.under(q)]; return { use, sug: this.help(q) };
  }
  under(q, last = true) { const st = this.s.api.state; return [...(q.say ? [h('p', {}, `Not worked out: ${q.say}`)] : []), ...q.checks.filter((c) => c.use > 1 || c === q.worst || this.wide).flatMap((c) => [h('span', { 'data-under': c.k }, CHECK[c.k]), h('b', { class: c.use > 1 ? 'over' : '', 'data-use': c.use.toFixed(4) }, howFull(c)), ...(this.wide || c.use > 1 ? [h('p', {}, checkSay(st, c))] : [])]), ...(q.checks.length ? [...(this.wide || q.worst.use > 1 ? q.tells.map((t) => h('p', {}, t)) : []), ...(q.worst.use > 1 && !this.help(q)?.some((x) => x.k === 'thick') ? [h('p', {}, 'No usual thickness of this kind of wall would hold it by itself')] : []), ...(last ? [h('p', {}, 'Of its limit, by the loads Stroom can count. An engineer has to check it')] : [])] : [])]; }
  help(q, all = false) { if (!(q?.worst?.use > 1)) return null; const S = this.s.api, key = `${all}|${S.ui.rev}|${q.wall}|${q.on[0]}|${Math.round(q.u)}`; if (this.heKey !== key) { this.heKey = key; this.he = S.wallHelp(q, all); } return this.he; }
  // the lintel that is offered for an opening in a wall that holds weight: shown as a ghost, put in by a tap
  lintel(id) { const S = this.s.api, key = `${S.ui.rev}|${id}`; if (this.liKey === key) return this.li; this.liKey = key; const q = S.offerLintel(id); return (this.li = q ? { t: `Put a lintel over it: ${secName(q.el.sec)}`, op: { t: 'addMember', kind: 'beam', id: S.rid2('be'), el: q.el, label: 'Put in a lintel' } } : null); }
  // a shape: the numbers that matter here, all of them behind Every setting. Each can be typed, or its name dragged left and right
  shape(id, sh, a, bad) {
    const S = this.s.api, T = S.shapes, N = [...(isRoof(sh) ? roofNumbers(sh) : numbersOf(sh, T.sec)), ...(this.wide || sh.wave ? waveNumbers(sh).map((q) => ({ ...q, l: { amp: 'Wave depth', phase: 'Wave shift' }[q.k] || q.l })) : []), ...(this.wide || sh.repeat ? repeatNumbers(sh, sh.repeat?.about ? 'round' : T.dir ?? 2) : [])], put = (q, v) => ({ t: 'setShape', id, set: q.set(v), label: `${q.l} ${UNITS[q.u].say(v)}` }), first = new Set(['h', 'pitch', 'over', 'rake', 'angle', 'rise', 'wide', 'deep', 'radius', 'size', 'n']), clash = (q) => (q.l === 'Turn' && sh.make === 'loft' ? 'Turned' : q.l);
    const fields = N.filter((q) => this.wide || first.has(q.k)).slice(0, this.wide ? 40 : 6).map((q) => ({ l: clash(q), v: UNITS[q.u].say(q.v), f: (t) => { const v = UNITS[q.u].read(t); if (!Number.isFinite(v)) return S.toast(q.u === 'len' ? 'Type a size like 36, 3\'6 or 1.2m' : 'Type a number'); if (v < q.min - 1e-6 && q.min >= 0) return S.toast(`${q.l} cannot be less than ${UNITS[q.u].say(q.min)}`); S.commit(put(q, v)); }, pull: { v: q.v, step: q.u === 'len' ? Math.max(1, q.step) : q.step, min: q.min, max: q.max, say: UNITS[q.u].say, op: (v) => put(q, v) } }));
    const how = sh.slope ? 'sloped' : { extrude: 'pulled', loft: `loft of ${(sh.sections?.length || 0) + 1} outlines`, sweep: 'swept', revolve: 'turned' }[sh.make], word = wordOf(sh), nm = (sh.name || word)[0].toUpperCase() + (sh.name || word).slice(1);
    return { key: id, t: nm, sub: `${how}${sh.join ? ', joined' : ''}`, fields: [...(this.wide ? [{ l: 'Name', v: sh.name || '', f: (t) => S.commit({ t: 'setShape', id, set: { name: t.trim().slice(0, 40) || null }, label: 'Named a shape' }) }] : []), ...fields], own: true, bad, acts: [a.turn, a.copy, a.mir, a.hide, a.lock, ...(Object.keys(S.state.grids || {}).length && drawnFloor(sh) ? [a.act('grid', gridOfFloor(S.state, sh) ? 'Let it stay' : 'Let it follow the grid', () => S.commit(floorOp(S.state, S.state.shapes[id])), '', !!gridOfFloor(S.state, sh))] : []), a.del] };
  }
  // A stair drawn run by run: how many risers each run has (the last takes what is left) and how deep each landing is
  // (a deeper landing moves the runs after it on, the way they leave it)
  runFields(id, q, F, len) {
    if (q.shape !== 'runs') return []; const S = this.s.api, pl = (S.A.stairs || []).find((x) => x.id === id); if (!pl) return [];
    const out = [], last = q.runs.length - 1, put = (runs, label) => S.commit({ t: 'setStair', id, set: { runs }, label });
    pl.frames.forEach((f, k) => {
      out.push(F(`Run ${k + 1} risers`, String(f.n), (t) => {
        const n = Math.round(+t); if (!(n >= 2)) return S.toast('Type a whole number of risers, 2 or more'); const runs = q.runs.map((r, j) => ({ ...r, n: pl.flights[j] }));
        if (k === last && last > 0) runs[k - 1].n = Math.max(2, runs[k - 1].n - (n - f.n)); runs[k].n = n;
        if (runs.slice(0, -1).reduce((a, r) => a + r.n, 0) + 2 > pl.n && k !== last) return S.toast(`That leaves the last run fewer than 2 of the ${pl.n} risers`);
        put(runs, `Run ${k + 1} of a stair: ${n} risers`);
      }, { off: last === 0 }));
      const deg = Math.round(f.c * f.L * 180 / Math.PI * 10) / 10;
      out.push(F(`Run ${k + 1} turns`, deg ? `${Math.abs(deg)}° ${deg > 0 ? 'right' : 'left'}` : 'straight', (t) => {
        const m = String(t).trim().toLowerCase(), v = parseFloat(m.replace(/[^0-9.+-]/g, '')), dir = /l/.test(m) ? -1 : 1;
        if (/^s/.test(m) || v === 0) return put(bendRun(q, f, k, 0), `Run ${k + 1} of a stair made straight`);
        if (!(Math.abs(v) > 0 && Math.abs(v) < 345)) return S.toast('Type how far the run turns, like 90 right or 180 left (under 345°)');
        put(bendRun(q, f, k, dir * Math.sign(v) * Math.abs(v) * Math.PI / 180 / f.L), `Run ${k + 1} of a stair turns ${Math.abs(v)}°`);
      }));
      const l = pl.landings.find((x) => x.run === k); if (!l) return;
      out.push(len(`Landing ${k + 1} depth`, Math.round(l.depth * 8) / 8, (i) => {
        if (!(i >= 12 && i <= 600)) return S.toast('Type a depth from 1 ft to 50 ft'); const dd = (i - l.depth) / 6, ang = (q.runs[k].d || 0) + (q.runs[k].c || 0) * f.L, w = [Math.cos(ang), Math.sin(ang)];
        put(q.runs.map((r, j) => (j > k ? { ...r, a: +(r.a + w[0] * dd).toFixed(6), b: +(r.b + w[1] * dd).toFixed(6) } : { ...r })), `Landing ${k + 1} of a stair ${Math.round(i)} in deep`);
      }));
    });
    if (q.rail && (q.rail.l || q.rail.r)) out.push(len('Railing height', q.rail.h ?? 36, (i) => { if (!(i >= 24 && i <= 72)) return S.toast('Type a railing height from 2 ft to 6 ft'); S.commit({ t: 'setStair', id, set: { rail: { ...q.rail, h: Math.round(i * 4) / 4 } }, label: `Railing ${Math.round(i)} in high` }); }));
    return out;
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
    l.addEventListener('pointermove', (e) => { if (x0 == null) return; const d = e.clientX - x0; if (Math.abs(d) > 3) moved = true; if (!moved) return; v = clampIn(Math.round((p.v + d * p.step * (e.shiftKey ? 0.2 : 1)) / p.step) * p.step, p.min, p.max); const o = p.op(v); if (!S.tryOp(o)) { op = o; i.value = p.say(v); } });
    const end = (keep) => { if (x0 == null) return; x0 = null; this.held = false; S.drop3(); if (keep && op) S.commit(op); this.sig = null; this.show(); }; l.addEventListener('pointerup', () => end(true)); l.addEventListener('pointercancel', () => end(false)); l.addEventListener('click', (e) => { if (moved) e.preventDefault(); });
  }
  grow(v) { this.wide = v; this.sig = null; this.show(); this.s.stood(); }
  show() {
    if (this.held) return; const s = this.s, S = s.api, el = s.ctx, room = !S.ui.selSet.size && S.ui.roomPt; if (s.solo || s.mode === 'elev' || S.placing || !S.solved) { el.hidden = true; this.sig = null; return this.put(null); }
    if (room) { this.wide = false; this.key = 'room'; el.hidden = !s.bodies.more.innerHTML; const sig = `room|${s.bodies.more.innerHTML.length}`; if (this.sig !== sig || !el.contains(s.bodies.more)) { this.sig = sig; this.put([s.bodies.more]); el.classList.add('full'); el.classList.remove('more'); } return; }
    const q = this.read(); if (!q) { el.hidden = true; this.key = null; this.sig = null; this.wide = false; return this.put(null); } if (this.key !== q.key) { this.key = q.key; this.wide = false; } el.hidden = false;
    const sig = JSON.stringify([q.key, q.t, q.sub, q.fields.map((f) => f.v), q.bad, [q.sug].flat().map((g) => g?.t), q.use?.map((e) => e.textContent), q.acts.map((a) => [a.i, a.t, a.on]), this.wide]); if (sig === this.sig) return; if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && this.wide) { this.sig = sig; return; } this.sig = sig; el.classList.remove('full'); el.classList.toggle('more', this.wide);
    const bad = (q.bad || []).slice(0, 2); this.put([h('div', { class: 'ins' }, h('h3', {}, q.t, q.sub ? h('small', { class: 'quiet' }, q.sub) : null), ...bad.map((b) => h('p', { class: `fault-t${b.hard ? '' : ' soft'}` }, h('i', { class: 'hz' }), h('span', {}, b.t))), ...[q.sug].flat().filter(Boolean).map((g) => this.ghost(g)), this.wide && !q.own ? null : h('div', { class: 'fs' }, ...q.fields.map((f) => this.field(f))), q.use?.length ? h('div', { class: 'works' }, ...q.use) : null, this.wide && !q.own ? h('div', { class: 'old more-b' }, s.bodies.more) : null, h('div', { class: 'acts' }, ...q.acts.map((a) => h('button', { class: 'b sm', html: icon(a.i, { size: 20 }), 'data-tip': a.t, 'data-key': a.k || '', 'data-act': a.i, 'aria-label': a.t, 'aria-pressed': a.on == null ? null : `${!!a.on}`, onclick: () => a.f() })), h('span', { class: 'sp' }), h('button', { class: 'b sm', id: 'sMoreSet', html: icon(this.wide ? 'close' : 'tune', { size: 20 }), 'data-tip': this.wide ? 'Fewer settings' : 'Every setting', 'aria-label': this.wide ? 'Fewer settings' : 'Every setting', onclick: () => this.grow(!this.wide) })))]);
  }
  // the suggestion: pointing at it (or tabbing to it) shows the plan as it would be; a tap makes it, one step that undo takes back; Esc or moving off leaves it
  ghost(g) {
    const S = this.s.api, off = () => { if (peeking) { peeking = null; S.drop(); } }, on = () => { peeking = off; S.previewOp(g.op); };
    return h('button', { class: 'b sm sug', 'data-sug': '1', 'data-tip': 'Point to see it, tap to make it', onpointerenter: on, onfocus: on, onpointerleave: off, onblur: off, onclick: () => { off(); S.commit(g.op); } }, h('span', {}, `Try: ${g.t}`));
  }
  put(L) { const s = this.s, m = s.bodies.more; if (!L || !L.some((e) => e === m || e.contains(m))) if (m.parentElement !== s.store) s.store.append(m); const keep = [...s.ctx.children].filter((c) => c.classList.contains('gl-bg') || c.classList.contains('gl-rim')); s.ctx.replaceChildren(...keep, ...(L || [])); s.ctx.classList.toggle('old', !!L && L[0] === m); }
}
const clampIn = (v, a, b) => Math.max(a, Math.min(b, v));
