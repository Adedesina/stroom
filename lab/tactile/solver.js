// solver.js (tactile): Stroom's own engine (src/analyze.js, unchanged) in a thread, as in lab/studio/solver.js. It also sends what it found, in
// full, and tells more than one listener. fail: asked for by the page's "The check stops", to show what a real stop looks like.
import '../studio/worker-env.js';
import { analyze } from '../../src/analyze.js';
// A.through is a function (openings that come up from the level below): it cannot cross to another thread, and one level alone has none
let base = null, next = null, timer = 0; const ports = [];
const run = () => {
  timer = 0; const q = next; next = null; if (!q || !base) return; const t = performance.now();
  try {
    if (q.fail) throw new Error('stopped on purpose'); const A = analyze({ ...base, walls: q.walls, doors: q.doors, furn: q.furn }, { sun: null, upper: true }), ms = performance.now() - t, F = A.checks;
    const found = F.map((c) => ({ key: c.key, rule: c.rule, kind: c.kind, level: c.level, msg: c.msg, furn: c.furn, at: c.at })), tall = A.furn.filter((p) => p.def.h >= 60).map((p) => ({ ...p.fp, high: p.def.h / 12 })), swings = A.doors.filter((d) => d.valid && d.swingPoly).map((d) => ({ id: d.id, P: d.swingPoly }));
    A.through = A.sunOn = A.sunRooms = A.navAt = null; A.checks = []; A.furn = []; for (const p of ports) p.postMessage({ k: 'solved', rev: q.rev, A, walls: q.walls, doors: q.doors, tall, clearH: base.clearH });
    postMessage({ k: 'solved', rev: q.rev, ms, doors: A.doors, notes: found.filter((c) => c.furn), rooms: A.rooms.map((r) => ({ name: r.name, tag: r.tag, area: r.area })), found, swings });
  } catch (e) { postMessage({ k: 'failed', rev: q.rev, why: String(e.message || e) }); }
};
onmessage = ({ data: m }) => { if (m.k === 'port') ports.push(m.port); else if (m.k === 'base') base = m.state; else if (m.k === 'solve') { next = m; if (!timer) timer = setTimeout(run, 0); } };
