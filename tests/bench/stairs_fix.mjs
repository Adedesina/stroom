// Landings put into random stairs, moved, made deeper and taken out again, and what the code speaks against put right by itself (src/stairfix.js).
//   node tests/bench/stairs_fix.mjs 1 60      seeds of stairs_random.js
// Every stair that comes out is built and judged on its solids like the random ones. Counted too: ends that moved though they were to stay, and a fault that is there after its fix.
import { randomStair, judge } from './stairs_random.js';
const S = await import('../../src/stairs.js'), P = await import('../../src/stairparts.js'), C = await import('../../src/stairclash.js'), X = await import('../../src/stairfix.js');
const [a, b] = process.argv.slice(2).map(Number), K = { stairPlan: S.stairPlan, partsOfStair: P.partsOfStair, clashesOf: C.clashesOf }, bad = {}, put = (k, s, v = '') => (bad[k] ||= []).push(`${s} ${v}`.trim()), n = { stairs: 0, landing: 0, moved: 0, out: 0, fixed: 0, faults: 0, cured: 0, judged: 0 }, t0 = Date.now();
const ends = (p) => [p.frames[0].s, p.frames.at(-1).e], apart = (p, q) => Math.max(...ends(p).map((e, i) => Math.hypot(e[0] - ends(q)[i][0], e[1] - ends(q)[i][1]))) * 6;
for (let s = a; s <= b; s++) {
  const q = randomStair(s), plan = (st) => S.stairPlan(st, q.rise, q.slab); let p0; try { p0 = plan(q.st); } catch { continue; } if (!p0.steps || p0.say) continue; const was = judge(q, K); if (was.state !== 'built' || !was.sound) continue; n.stairs++;
  const look = (name, st) => { let p; try { p = plan(st); } catch (e) { put(`${name}: threw`, s, e.message); return null; } if (p.say) { put(`${name}: cannot be built`, s, p.say.slice(0, 90)); return null; } const r = judge({ ...q, st }, K); n.judged++; if (r.state !== 'built') put(`${name}: ${r.state}`, s, r.say?.slice(0, 90)); else { if (!r.sound) put(`${name}: not sound`, s, JSON.stringify([...r.clashes, ...r.open, ...r.flicker, ...r.unsure][0]).slice(0, 170)); if (r.missing.length > was.missing.length) put(`${name}: missing`, s, r.missing.join()); } return p; };
  try {
    const set = X.withLanding(q.st, q.rise, q.slab); if (set) {
      n.landing++; const st = { ...q.st, ...set }, p = look('landing', st); if (p) {
        const k = p.landings.find((l) => X.goesOn(st, p, l.run))?.run; if (k == null) put('landing: it cannot be moved', s); else {
          const i = p.frames[k].n, all = i + p.frames[k + 1].n, at = 2 + ((s * 7) % (all - 3)), w = X.cutSet(st, p, k, { i: at === i ? (i > 3 ? i - 1 : i + 1) : at }); if (!w) put('moved: nothing came', s); else { n.moved++; const m = look('moved', { ...st, ...w }); if (m && apart(m, p) > 0.05) put('moved: an end moved', s, apart(m, p).toFixed(2)); if (m && m.n !== p.n) put('moved: other risers', s); const tight = (z) => (X.wrongs(z, q.rise, q.slab) || []).filter((x) => /^(narrow|walk)/.test(x)).map((x) => x.split(':')[0]), had = tight(st); if (m && p.frames[k].line && tight({ ...st, ...w }).some((x) => !had.includes(x))) put('moved: steps too narrow now', s); }
          const o = X.cutSet(st, p, k, null); if (!o) put('out: nothing came', s); else { n.out++; const m = look('out', { ...st, ...o }); if (m && m.landings.length !== p.landings.length - 1) put('out: still there', s); } } } }
    const keys = X.wrongs(q.st, q.rise, q.slab) || [], room = q.walls.map((w) => w.v.slice(0, 4).map((v) => [v[0], v[1]])), F = X.offers(q.st, q.rise, q.slab, keys, room);      // the walls of the room go along, as in the app
    n.faults += keys.length; n.cured += Object.keys(F.each).length;
    if (F.all) { n.fixed++; const p = look('all fixed', { ...q.st, ...F.all.set }); if (p) { const now = X.wrongs({ ...q.st, ...F.all.set }, q.rise, q.slab); if (now.length !== F.all.left.length) put('all fixed: says another thing', s); } }
  } catch (e) { put('threw', s, `${e.message} ${String(e.stack).split('\n')[1]?.trim()}`); }
  if (Date.now() - t0 > (+process.env.SECONDS_EACH || 60) * 1e3) { put('stopped for time at', s); break; }
}
console.log(JSON.stringify(n)); for (const [k, L] of Object.entries(bad)) console.log(`${L.length}  ${k} | ${L.slice(0, 6).join(' ; ')}`); process.exit(0);
