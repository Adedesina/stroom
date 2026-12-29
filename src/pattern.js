// pattern.js: a sheet with a design cut through it again and again (2026-12-28): a gate, a screen, a panel in a wall. It is kept as make.cut on an opening with nothing else in it
// (then the sheet fills the opening), or on a door (then its leaves are cut). Everything is worked out from these few numbers, so the holes follow any new size:
//   k     the shape cut out: a name of SHAPES, or 'own'
//   own   its outline, drawn by hand: [[x, z], ...] in a box from -0.5 to 0.5 · turn: how many times it is repeated round the middle
//   size  how far across one is, inches · gap: the least left between two in a row · up: the least between two rows, the same as gap if it is not there · edge: the solid border round the whole
//   shift true: every other row stands between the ones under it · band: true: a line of small slots between the rows
//   thick how thick the sheet is (a door has its own thickness)
// A shape that does not go in whole is left out, never cut in half. Nothing here touches the page.
import { RULES } from './rules.js';
import { difference, union, ringArea } from './walls.js';
import { inset, areaOf } from './loft.js';

export const SHAPES = { flower: 'Flower', star: 'Star', leaf: 'Leaves', circle: 'Circle', diamond: 'Diamond', square: 'Square', slot: 'Slot' };
export const CUT = RULES.panelCut.value;
export const asCut = (P) => ({ ...CUT, ...(P || {}) });
export const panelCut = (o) => (o?.fill === 'none' && o.make?.cut ? asCut(o.make.cut) : null), doorCut = (d) => (d?.make?.cut && !d.up && !d.glass && !d.glazed && !d.lift ? asCut(d.make.cut) : null);
// is it a hole one can go through? Not with a sheet in it
export const isOpen = (o) => o?.fill === 'none' && !o.make?.cut;

const TAU = 2 * Math.PI, turned = (r, a) => { const c = Math.cos(a), s = Math.sin(a); return r.map(([x, y]) => [x * c - y * s, x * s + y * c]); }, ccw = (r) => (areaOf(r) < 0 ? [...r].reverse() : r);
// a petal from r0 to r1 out from the middle, pointed at both ends, half as wide as w
const petal = (r0, r1, w) => { const n = 5, side = (k) => Array.from({ length: n - 1 }, (_, i) => { const t = (i + 1) / n; return [k * w * Math.sin(Math.PI * t ** 1.25) ** 0.8, r0 + (r1 - r0) * t]; }); return [[0, r0], ...side(1), [0, r1], ...side(-1).reverse()]; };
const round = (n, f) => Array.from({ length: n }, (_, i) => turned([[0, f(i)]], (TAU * i) / n)[0]);
const DRAW = {
  flower: () => Array.from({ length: 8 }, (_, i) => turned(petal(0.12, 0.5, 0.108), (TAU * i) / 8)), leaf: () => Array.from({ length: 4 }, (_, i) => turned(petal(0.07, 0.5, 0.15), Math.PI / 4 + (TAU * i) / 4)),
  star: () => [round(16, (i) => (i % 2 ? 0.24 : 0.5))], circle: () => [round(20, () => 0.5)], diamond: () => [[[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]]], square: () => [[[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]], slot: () => [[[-0.5, -0.1], [0.5, -0.1], [0.5, 0.1], [-0.5, 0.1]]],
};
const memo = new Map();
// the outlines of one shape, one inch across, and the box it takes: { rings, w, h }
export function shapeOf(P) {
  const key = P.k === 'own' ? JSON.stringify([P.own, P.turn || 1]) : P.k; if (memo.has(key)) return memo.get(key);
  let R; if (P.k === 'own' && P.own?.length > 2) { const n = Math.max(1, Math.min(24, Math.round(P.turn || 1))); R = union(Array.from({ length: n }, (_, i) => ccw(turned(P.own, (TAU * i) / n)).map(([x, y]) => [x * 100, y * 100]))).map((r) => r.map(([x, y]) => [x / 100, y / 100])).filter((r) => ringArea(r) > 1e-4); } else R = (DRAW[P.k] || DRAW.flower)();
  R = R.map(ccw); const X = R.flat().map((p) => p[0]), Y = R.flat().map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), k = 1 / Math.max(x1 - x0, y1 - y0, 1e-6), m = [(x0 + x1) / 2, (y0 + y1) / 2];
  const out = { rings: R.map((r) => r.map(([x, y]) => [(x - m[0]) * k, (y - m[1]) * k])), w: (x1 - x0) * k, h: (y1 - y0) * k }; if (memo.size > 60) memo.clear(); memo.set(key, out); return out;
}
// a line drawn by hand, as an outline: few points, its box from -0.5 to 0.5 about the middle of the sheet it was drawn on. null if it closes nothing
export function drawnShape(points) {
  const near = (P, e) => { if (P.length < 3) return P; const a = P[0], b = P[P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let k = 0, far = 0; P.forEach((p, i) => { const d = L < 1e-9 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L; if (d > far) { far = d; k = i; } }); return far <= e ? [a, b] : [...near(P.slice(0, k + 1), e).slice(0, -1), ...near(P.slice(k), e)]; };
  let P = points; for (const e of [0.008, 0.015, 0.03]) { P = near([...points, points[0]], e).slice(0, -1); if (P.length <= 36) break; } if (P.length < 3) return null;
  const R = union([P.map(([x, y]) => [x * 100, y * 100])]).concat(union([[...P].reverse().map(([x, y]) => [x * 100, y * 100])])).filter((r) => ringArea(r) > 0).sort((a, b) => ringArea(b) - ringArea(a))[0]; return R && ringArea(R) > 60 ? R.map(([x, y]) => [Math.round(x * 10) / 1000, Math.round(y * 10) / 1000]) : null;
}
const holds = (r, [x, y]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [e, f] = r[j]; if (b > y !== f > y && x < ((e - a) * (y - b)) / (f - b) + a) c = !c; } return c; };
// The holes in a sheet: outline is its edge, in inches. { holes, across, up, n, open: how much of it is hole, 0 to 1 } or, with nothing cut, why in say
export function holesOf(outline, cut) {
  const P = asCut(cut), key = JSON.stringify([outline, P]); if (memo.has(key)) return memo.get(key);
  const O = ccw(outline), X = O.map((p) => p[0]), Z = O.map((p) => p[1]), box = [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)], W = box[2] - box[0] - 2 * P.edge, H = box[3] - box[1] - 2 * P.edge, S = shapeOf(P), w = S.w * P.size, h = S.h * P.size, sl = Math.max(0.6, P.size * 0.14), sh = sl * 0.5, rise = Math.max(P.up ?? P.gap, P.band ? sh + P.gap : 0);
  const none = (say) => ({ holes: [], across: 0, up: 0, n: 0, open: 0, say }), nx = Math.floor((W + P.gap) / (w + P.gap) + 1e-6), nz = Math.floor((H + rise) / (h + rise) + 1e-6); let out;
  if (nx < 1 || nz < 1) out = none('The shape is too big for this panel: make it smaller, or the border narrower'); else if (nx * nz * S.rings.length > CUT.most) out = none(`That would be ${(nx * nz * S.rings.length).toLocaleString('en-US')} holes. Make the shape or the space between bigger: ${CUT.most.toLocaleString('en-US')} is the most in one panel`);
  else {
    // shared out evenly: the space between grows a little, the border stays as it was asked for
    const px = nx > 1 ? (W - w) / (nx - 1) : 0, pz = nz > 1 ? (H - h) / (nz - 1) : 0, x0 = nx > 1 ? box[0] + P.edge + w / 2 : (box[0] + box[2]) / 2, z0 = nz > 1 ? box[1] + P.edge + h / 2 : (box[1] + box[3]) / 2, flat = O.length === 4 && O.every((p) => [box[0], box[2]].some((x) => Math.abs(x - p[0]) < 1e-6) && [box[1], box[3]].some((z) => Math.abs(z - p[1]) < 1e-6));
    const inner = flat ? null : inset(O, Math.max(0.05, P.edge - 0.01), (p, b) => difference([p], b)), fits = (R) => flat || R.every((r) => r.every((p) => inner.some((q) => holds(q, p)))), holes = []; let n = 0;
    const put = (R, x, z, k) => { const at = R.map((r) => r.map(([a, b]) => [x + a * k, z + b * k])); if (!fits(at)) return false; holes.push(...at); return true; };
    for (let j = 0; j < nz; j++) { const odd = P.shift && j % 2 && nx > 1; for (let i = 0; i < nx - (odd ? 1 : 0); i++) n += put(S.rings, x0 + px * (i + (odd ? 0.5 : 0)), z0 + pz * j, P.size); }
    if (P.band && nz > 1) { const m = Math.max(1, Math.floor(W / (sl * 1.8))), s = W / m, bar = [[[-sl / 2, -sh / 2], [sl / 2, -sh / 2], [sl / 2, sh / 2], [-sl / 2, sh / 2]]]; for (let j = 0; j + 1 < nz; j++) for (let i = 0; i < m; i++) put(bar, box[0] + P.edge + s * (i + 0.5), z0 + pz * (j + 0.5), 1); }
    out = n ? { holes, across: nx, up: nz, n, open: holes.reduce((a, r) => a + Math.abs(areaOf(r)), 0) / Math.abs(areaOf(O)) } : none('No whole shape goes in inside this outline: make it smaller');
  }
  if (memo.size > 200) memo.clear(); memo.set(key, out); return out;
}
// what a tray says of it. Under a curve, or with shifted rows, fewer go in than a full grid holds, so it says how many do
export const tallyOf = (H) => (H.say ? H.say : `${H.n < H.across * H.up ? `${H.n} go in whole` : `${H.across} across, ${H.up} up`}. ${Math.round(H.open * 100)}% of it is open`);
// the design the next one gets: the last one that was made here
export const nextCut = (ui) => { if (ui.cutNext) return { ...ui.cutNext }; const { least, most, ...c } = CUT; void least; void most; return c; };
export const nextPanel = (ui) => ({ fill: 'none', make: { cut: nextCut(ui), ...(ui.cutColor ? { color: ui.cutColor } : {}) } });
