// light.js: three questions about the whole floor, asked by turning a knob, so each must be answered in the time of a frame or two.
//   sun    which floor has direct sun at this minute        a line from the floor to the sun, which must be outdoors by the time it is as high
//          as the ceiling: through glass (each pane by its own sill and head), over what is low, stopped by what is solid. The engine
//          (src/analyze.js) lets a 42 in railing stop the sun like a wall and takes every pane for a 30 to 84 in window; here both are as drawn.
//          Neither knows the floor above, so its shade is not counted
//   day    how far every spot is from glass it can see       worked out by the engine, passed on
//   walk   where a body of this width can go from the start  the engine's own way of walking the grid (navigate), with any width
import '../studio/worker-env.js';
import { navigate } from '../../src/analyze.js';
import { SEASONS, sunAt } from '../../src/sun.js';
import { centerline, pathLength } from '../../src/walls.js';
import { facetPiece } from '../../src/openings.js';
import { CELL_FT } from '../../src/rules.js';
const B = 4; let top = 8;
let inn = null, hall = null, A = null, S = [], bins = null, bw = 0, bh = 0, tall = [], stamp = null, turn = 0, ctx = null, gen = 0, jobs = {}, timer = 0;
// how far along the first line the two meet, 0 to 1, or -1
const cross = (ax, ay, bx, by, c, d) => { const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px), a1 = o(ax, ay, bx, by, c[0], c[1]), a2 = o(ax, ay, bx, by, d[0], d[1]); if (a1 > 0 === a2 > 0) return -1; const b1 = o(c[0], c[1], d[0], d[1], ax, ay), b2 = o(c[0], c[1], d[0], d[1], bx, by); return b1 > 0 === b2 > 0 ? -1 : b1 / (b1 - b2); };
const inBox = (x0, y0, x1, y1, R) => { let a = 0, b = 1; for (const [p, d, lo, hi] of [[x0, x1 - x0, R.x, R.x + R.w], [y0, y1 - y0, R.y, R.y + R.h]]) { if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return -1; continue; } let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u]; a = Math.max(a, u); b = Math.min(b, v); if (a >= b) return -1; } return a; };
function take(m) {
  A = m.A; tall = m.tall; gen++; const { W, H, ox, oy } = A; S = [];
  top = (m.clearH ?? 96) / 12; for (const w of Object.values(m.walls)) { const P = centerline(w), L = pathLength(P), h = (w.height ?? 1e4) / 12, G = A.wins.filter((g) => g.valid && g.wall === w.id).sort((p, q) => p.s0 - q.s0), put = (p, q, lo, hi) => { if (q - p < 1e-6) return; const Q = facetPiece(P, p, q); for (let k = 1; k < Q.length; k++) S.push([Q[k - 1], Q[k], lo, hi]); }; let cur = 0; for (const g of G) { put(cur, g.s0, 0, h); if (g.sill > 0) put(g.s0, g.s1, 0, g.sill / 12); put(g.s0, g.s1, (g.head ?? 84) / 12, h); cur = Math.max(cur, g.s1); } put(cur, L, 0, h); }      // what stops the sun: from this height to that
  // walls by the square they pass through, so a line asks only those on its way
  bw = Math.ceil(W / B) + 2; bh = Math.ceil(H / B) + 2; bins = Array.from({ length: bw * bh }, () => null); S.forEach(([p, q], i) => { const x0 = Math.floor((Math.min(p[0], q[0]) - ox) / B - 0.05), x1 = Math.floor((Math.max(p[0], q[0]) - ox) / B + 0.05), y0 = Math.floor((Math.min(p[1], q[1]) - oy) / B - 0.05), y1 = Math.floor((Math.max(p[1], q[1]) - oy) / B + 0.05); for (let y = Math.max(0, y0); y <= Math.min(bh - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(bw - 1, x1); x++) (bins[y * bw + x] ||= []).push(i); }); stamp = new Int32Array(S.length); turn = 0;
  const sum = (c, r, f) => { const Q = new Int32Array((c + 1) * (r + 1)); for (let j = 0; j < r; j++) { let n = 0; for (let i = 0; i < c; i++) { n += f(i, j); Q[(j + 1) * (c + 1) + i + 1] = Q[j * (c + 1) + i + 1] + n; } } return (x0, y0, x1, y1) => { x0 -= ox; x1 -= ox; y0 -= oy; y1 -= oy; return x1 <= x0 || y1 <= y0 ? 0 : Q[y1 * (c + 1) + x1] - Q[y0 * (c + 1) + x1] - Q[y1 * (c + 1) + x0] + Q[y0 * (c + 1) + x0]; }; };
  ctx = { W, H, ox, oy, PO: sum(W, H, (i, j) => (A.occ[j * W + i] >= 0 ? 1 : 0)), PV: sum(W + 1, H, (x, j) => (A.vE[x * H + j] === 1 ? 1 : 0)), PH: sum(W, H + 1, (i, y) => (A.hE[y * W + i] === 1 ? 1 : 0)) };
  inn = new Uint8Array(W * H); hall = new Uint8Array(W * H); const well = new Set(A.rooms.filter((r) => r.open && !r.out).map((r) => r.id)); const skip = new Set(A.rooms.filter((r) => r.out || r.open).map((r) => r.id)); for (let c = 0; c < W * H; c++) inn[c] = A.roomOf[c] >= 0 && !skip.has(A.roomOf[c]) ? 1 : 0; for (let c = 0; c < W * H; c++) hall[c] = well.has(A.roomOf[c]) ? 1 : 0;      // a terrace and an open well are not floor inside
  postMessage({ k: 'floor', gen, W, H, ox, oy, roomOf: A.roomOf, inn, day: A.day, rooms: A.rooms.map((r) => ({ id: r.id, name: r.name, tag: r.tag, area: r.area, open: !!r.open, out: !!r.out })) });
}
function lit(c, sun, ux, uy) {
  const { W, H, ox, oy } = A, x = (c % W) + 0.5 + ox, y = ((c / W) | 0) + 0.5 + oy, far = top / sun.tanAlt / CELL_FT, ex = x + ux * far, ey = y + uy * far, i = Math.floor(ex - ox), j = Math.floor(ey - oy); if (i >= 0 && j >= 0 && i < W && j < H && (inn[j * W + i] || hall[j * W + i])) return false;      // still under this ceiling
  const me = ++turn, end = Math.min(far, W + H);
  for (let s = 0; s <= end + 1; s += 1) { const q = Math.min(s, far), bx = Math.floor((x + ux * q - ox) / B), by = Math.floor((y + uy * q - oy) / B); if (bx < -1 || by < -1 || bx > bw || by > bh) break; for (let v = by - 1; v <= by + 1; v++) for (let u = bx - 1; u <= bx + 1; u++) { if (u < 0 || v < 0 || u >= bw || v >= bh) continue; const L = bins[v * bw + u]; if (L) for (const n of L) if (stamp[n] !== me) { stamp[n] = me; const g = S[n], k = cross(x, y, ex, ey, g[0], g[1]); if (k >= 0 && k * top >= g[2] && k * top < g[3]) return false; } } }
  for (const R of tall) { const k = inBox(x, y, ex, ey, R); if (k >= 0 && k * top < R.high) return false; } return true;
}
function sun(q) { const s = sunAt(A.site, SEASONS[q.season], q.minutes), N = A.W * A.H, on = new Uint8Array(N); let n = 0; if (s.up) { const l = Math.hypot(s.dx, s.dy) || 1; for (let c = 0; c < N; c++) if (inn[c] && lit(c, s, s.dx / l, s.dy / l)) { on[c] = 1; n++; } } postMessage({ k: 'sun', gen, q, on, sf: n / 4, az: s.az, alt: s.alt, up: s.up }, [on.buffer]); }
// the whole day, looked at in every ninth square: a shape to aim by, not a figure to quote
function year(season) { const { W, H } = A, out = []; for (let m = 240; m <= 1290; m += 30) { const s = sunAt(A.site, SEASONS[season], m); let n = 0; if (s.up) { const l = Math.hypot(s.dx, s.dy) || 1; for (let j = 1; j < H; j += 3) for (let i = 1; i < W; i += 3) { const c = j * W + i; if (inn[c] && lit(c, s, s.dx / l, s.dy / l)) n++; } } out.push([m, (n * 9) / 4, Math.max(0, s.alt)]); } postMessage({ k: 'curve', gen, season, out }); }
function reach(k, at) { const { W, H, ox, oy, roomOf } = A, cx = Math.floor(at[0] - ox), cy = Math.floor(at[1] - oy), st = []; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const x = cx + i - (k >> 1), y = cy + j - (k >> 1); if (x >= 0 && y >= 0 && x + k <= W && y + k <= H && roomOf[(cy + j) * W + cx + i] === roomOf[cy * W + cx]) st.push([x, y, Math.hypot(i, j)]); } st.sort((a, b) => a[2] - b[2]); const nav = navigate(ctx, k, st); if (!nav) return null; const got = new Set(); for (let c = 0; c < W * H; c++) if (nav.cover[c] && roomOf[c] >= 0) got.add(roomOf[c]); return { cover: nav.cover, got: [...got] }; }
const DO = { sun, curve: (q) => year(q.season), walk: (q) => { const r = reach(q.w, q.at); postMessage({ k: 'walk', gen, q, ...(r || { cover: new Uint8Array(A.W * A.H), got: [] }) }); }, steps: (q) => postMessage({ k: 'steps', gen, at: q.at, out: q.widths.map((w) => [w, reach(w, q.at)?.got || []]) }) };
// only the newest question of each kind is answered
const run = () => { timer = 0; const [k] = Object.keys(jobs); if (!k || !A) return; const q = jobs[k]; delete jobs[k]; DO[k](q); if (Object.keys(jobs).length) timer = setTimeout(run, 0); };
const ask = (m) => { delete jobs[m.k]; jobs[m.k] = m; if (!timer) timer = setTimeout(run, 0); };
onmessage = ({ data: m }) => { if (m.k === 'port') m.port.onmessage = ({ data: q }) => { if (q.k === 'solved') { take(q); if (Object.keys(jobs).length && !timer) timer = setTimeout(run, 0); } }; else if (DO[m.k]) ask(m); };
