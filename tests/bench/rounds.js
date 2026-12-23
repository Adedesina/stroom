// rounds.js (bench): roofs over curved walls: circles, half circles, ovals made of arcs, and houses with rounded corners, at many sizes and places (src/slope.js, src/solids.js). Test data, no houses.
import { analyze } from '../../src/analyze.js';
import { outlinesOf } from '../../src/follow.js';
import { baseState, applyOp, OPEN_SITE } from '../../src/model.js';
import { solidOf } from '../../src/solids.js';
import { closed, volume } from '../../src/loft.js';
import { edgesOf } from '../../src/built.js';

// Outlines by the middle of their walls, in cells, clockwise as they are seen: [[x, y, how far the wall that begins here bows out]...]. r: half the width, c: the middle
export const KINDS = {
  circle: (r) => [[-r, 0, r], [r, 0, r]],
  half: (r) => [[-r, 0, r], [r, 0, 0]],
  stadium: (r) => [[-r, -r, 0], [r, -r, r], [r, r, 0], [-r, r, r]],
  // two round ends and two flatter sides, each going on into the next in one direction (a = 60 degrees of the small circle on each side)
  oval: (r) => { const a = Math.PI / 3, k = r * 0.5, R = k + r / Math.sin(Math.PI / 2 - a) * 0.5, C = Math.cos(a), S = Math.sin(a), x = (R - k) * C, y = (R - k) * S, X = x + k * C, Y = k * S; return [[-X, -Y, R - y - Y], [X, -Y, k * (1 - C)], [X, Y, R - y - Y], [-X, Y, k * (1 - C)]]; },
  rounded: (r) => { const q = r * 0.4, b = q * (1 - Math.SQRT1_2), w = r, h = r * 0.7; return [[-w + q, -h, 0], [w - q, -h, b], [w, -h + q, 0], [w, h - q, b], [w - q, h, 0], [-w + q, h, b], [-w, h - q, 0], [-w, -h + q, b]]; },
};
export function house(kind, r, c, t, z = 108) {
  const s = baseState(OPEN_SITE); s.clearH = z; const P = KINDS[kind](r), g = (x) => Math.round(x * 1e4) / 1e4; P.forEach(([x, y, b], i) => { const [u, v] = P[(i + 1) % P.length]; applyOp(s, { t: 'addWall', id: `w${i}`, x1: g(x + c[0]), y1: g(y + c[1]), x2: g(u + c[0]), y2: g(v + c[1]), thick: t, ...(b ? { bulge: g(-b) } : {}) }); }); return s;
}
// (a half circle under 6 cells across its half holds hardly more room than wall, and is no house: follow.js, wholeOf)
// what is wrong with one of them, or null. Lines: the edges drawn on it that lie between two pieces of one curve
export function one(kind, r, c, t, slope) {
  const s = house(kind, r, c, t), L = outlinesOf(s, analyze(s).geo); if (L.length !== 1) return `${L.length} outlines`; const m = solidOf({ id: 'a', make: 'extrude', as: 'roof', at: { o: [0, 0, L[0].z], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: L[0].ring.map((p) => ({ p })) }, slope: { ...slope, on: L[0].ids } }); if (m.say) return m.say; if (!closed(m) || !(volume(m) > 0)) return 'not closed'; return null;
}
export function run({ kinds = Object.keys(KINDS), from = 5, to = 40, by = 3, mids = [[24, 34], [30, 30], [27.5, 31.5]], thick = [6, 8], slopes = [[0, 0], [4, 0], [8, 12], [14, 12]] } = {}) {
  const out = {}, t0 = performance.now(); for (const k of kinds) { const o = (out[k] = { n: 0, wrong: 0, some: [], slow: [0] }); for (let d = from * 12; d <= to * 12; d += by) for (const c of mids) for (const t of thick) for (const [pitch, over] of slopes) { if (k === 'half' && d < 72) continue; o.n++; const t1 = performance.now(); let w; try { w = one(k, d / 12, c, t, { pitch, over, thick: 8, ...(over ? { rake: over } : {}) }); } catch (e) { w = `broke: ${e.message}`; } const ms = performance.now() - t1; if (!(ms < o.slow?.[0])) o.slow = [Math.round(ms), d / 12, c, t, pitch, over]; if (w) { o.wrong++; if (o.some.length < 6) o.some.push([d / 12, c, t, pitch, over, w]); (o.by ||= {})[w] = (o.by[w] || 0) + 1; } } } out.ms = Math.round(performance.now() - t0); return out;
}
