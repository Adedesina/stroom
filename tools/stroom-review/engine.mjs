// Trusted: lives in /review, never in the source under review. Feeds drawings to the source's own engine and hands back what it made of them.
// It judges nothing. check.py does that, in another process and another language, from the drawing it sent in.
import { readFileSync } from 'node:fs';
const out = JSON.stringify, write = process.stdout.write.bind(process.stdout);
globalThis.window = globalThis;      // vendor/suncalc.js puts itself on the window
const job = JSON.parse(readFileSync(new URL('./job.json', import.meta.url), 'utf8'));
const { baseState, applyOp, stamp, OPEN_SITE } = await import('./src/model.js'), { analyze } = await import('./src/analyze.js'), { wallPrisms } = await import('./src/prisms.js');
const build = (ops) => { const s = baseState(OPEN_SITE); for (const o of JSON.parse(out(ops))) applyOp(s, o); return s; };
const look = (s) => { const g = analyze(s).geo; return { walls: s.walls, doors: s.doors, rings: Object.fromEntries([...g.walls].map(([k, w]) => [k, w.rings])), prisms: wallPrisms(g, false).map((p) => ({ id: p.id, part: p.part, y0: p.y0, y1: p.y1, rings: p.rings })) }; };
const results = job.cases.map((c) => {
  const ops = [...c.walls.map((w) => ({ t: 'addWall', ...w })), ...c.doors.map((d) => ({ t: 'addDoor', ...d }))], r = { name: c.name, first: look(build(ops)) };
  if (c.move) { const op = { t: 'xform', walls: [c.move.id], furn: [], stairs: [], m: [1, 0, 0, 1, c.move.dx, c.move.dy] }; stamp(op); r.moved = look(build([...ops, op])); r.undone = look(build(ops)); }
  return r;
});
write(job.nonce + out({ results }) + '\n', () => process.exit(0));      // modules made for a page may leave something waiting
