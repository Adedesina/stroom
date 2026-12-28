// understair.js: the room under a stair, and how high it is (2026-12-27). docs/geometry/STAIRS.md, section 5b.
//
// A bathroom under a landing, a store under the flight: that floor is real, but its ceiling is the underside of the stair. Worked out from the stair as it stands (staircheck.js: bodies), never stored.
// Pure. Heights are inches over the floor of the level the stair climbs from. A stair that is solid down to the floor has no room under it: 0.
import { bodies } from './staircheck.js';
import { overlapArea, inPoly } from './stairs.js';
import { CELL_IN } from './walls.js';

const kept = new WeakMap(), STEP = 10;      // in: a step no higher than this in a doorway is stepped over
const bodiesOf = (pl) => { let b = kept.get(pl); if (!b) { b = pl.lift || pl.esc || pl.say || !pl.steps ? null : bodies(pl).map((q) => { const X = q.poly.map((p) => p[0]), Y = q.poly.map((p) => p[1]); return { ...q, box: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }; }); if (b) b.box = [0, 1, 2, 3].map((i) => b.reduce((m, q) => (i < 2 ? Math.min(m, q.box[i]) : Math.max(m, q.box[i])), i < 2 ? Infinity : -Infinity)); kept.set(pl, b); } return b; };
const boxed = (P) => { const X = P.map((p) => p[0]), Y = P.map((p) => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }, meets = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
// how high it is at one point, or null: no stair over it. (Of a lift or an escalator: 0, nobody goes under it)
export function heightAt(stairs, x, y) { let h = null; for (const pl of stairs || []) { const B = bodiesOf(pl); if (B) { const q = B.box; if (x < q[0] || x > q[2] || y < q[1] || y > q[3]) continue; } if (!B) { if (pl.outline && inPoly([x, y], pl.outline)) return 0; continue; } for (const b of B) if (x >= b.box[0] && x <= b.box[2] && y >= b.box[1] && y <= b.box[3] && (h == null || b.lo < h) && inPoly([x, y], b.poly)) h = b.lo; } return h; }
// the least height over a piece of floor (a ring), or null; and which stair it is. over: only what is higher than this counts
export function heightOver(stairs, ring, { over = 0, most = Infinity, least = 0.02 } = {}) {
  const box = boxed(ring); let h = null, by = null; for (const pl of stairs || []) { const B = bodiesOf(pl); if (!B) { if (pl.outline && overlapArea([ring], pl.outline) > least) return { h: 0, by: pl }; continue; } for (const b of B) if (b.hi > over && b.lo < most && (h == null || b.lo < h) && meets(box, b.box) && overlapArea([b.poly], ring) > least) { h = b.lo; by = pl; } } return h == null ? null : { h, by };
}
// what a stair leaves of a doorway: the floor under the opening and a foot before and behind it. head: how high the opening is
export function leftIn(stairs, g, head, deep = 12) {
  const a = g.P?.[0], b = g.P?.[g.P.length - 1]; if (!a || !stairs?.length) return null; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(L > 0.1)) return null;
  const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-t[1], t[0]], e = (g.t || 0) / 2 + deep / CELL_IN, at = (u, v) => [a[0] + t[0] * u + n[0] * v, a[1] + t[1] * u + n[1] * v], q = heightOver(stairs, [at(0.1, -e), at(L - 0.1, -e), at(L - 0.1, e), at(0.1, e)], { over: STEP, most: head - 0.5, least: 0.05 }); return q;
}
// of a room: { lo, hi: the lowest and highest place under a stair (in), under: square feet under one, high: of those, with this much height or more, all: under stairs altogether } or null
export function lowOf(stairs, cells, at, high) {
  let lo = Infinity, hi = 0, n = 0, up = 0; for (const c of cells) { const [x, y] = at(c), h = heightAt(stairs, x, y); if (h == null) continue; n++; if (h < lo) lo = h; if (h > hi) hi = h; if (h >= high) up++; }
  const k = (CELL_IN / 12) ** 2; return n ? { lo, hi, under: n * k, high: up * k, share: n / cells.length } : null;
}
