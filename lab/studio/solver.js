// solver.js: Stroom's own engine (src/analyze.js, unchanged) in a thread of its own. On SEDIMENT level 8 it takes 350 to 600 ms. On the page
// that was a freeze after every change to a wall; here the hand never waits for it. Only the newest question is answered.
import './worker-env.js';
import { analyze } from '../../src/analyze.js';
// A.through is a function (openings that come up from the level below): it cannot cross to another thread, and one level alone has none
let base = null, next = null, timer = 0, painter = null;
const run = () => {
  timer = 0; const q = next; next = null; if (!q || !base) return; const t = performance.now();
  try { const A = analyze({ ...base, walls: q.walls, doors: q.doors, furn: q.furn }, { sun: q.sun, upper: true }), ms = performance.now() - t, notes = A.checks.filter((c) => c.furn).map((c) => ({ furn: c.furn, msg: c.msg, level: c.level })); A.through = A.sunOn = A.sunRooms = A.navAt = null; A.checks = []; A.furn = []; painter.postMessage({ k: 'solved', rev: q.rev, A, walls: q.walls, doors: q.doors }); postMessage({ k: 'solved', rev: q.rev, ms, doors: A.doors, notes, rooms: A.rooms.map((r) => ({ name: r.name, tag: r.tag, area: r.area })) }); }
  catch (e) { postMessage({ k: 'failed', rev: q.rev, why: String(e.message || e) }); }
};
onmessage = ({ data: m }) => { if (m.k === 'port') painter = m.port; else if (m.k === 'base') base = m.state; else if (m.k === 'solve') { next = m; if (!timer) timer = setTimeout(run, 0); } };
