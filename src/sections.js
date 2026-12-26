// sections.js: what columns and beams are made of: materials, sizes and their strength (docs/geometry/STRUCTURE.md). Every value says where it is from.
// A section is plain data: { mat: 'sawn' | 'built' | 'glulam' | 'lvl' | 'timber' | 'steel' | 'concrete', grade, ... }
//   sawn: b, d · built and lvl: b (one ply), d, n (plies) · glulam, timber: b, d · steel: name (steelshapes.js) · concrete: b, d, bars { bot: [how many, size], top: [how many, size], tie: [size, inches apart], cover }
//   round: true: d across, for a column
import { RULES } from './rules.js';
import { STEEL } from './steelshapes.js';
import { BARS, rect, twistJ } from './beammath.js';
const NDS = 'NDS 2018 Supplement Table 4A (AWC, February 2024 printing), read', RECALL = 'recalled, to verify', T4D = { source: 'NDS 2018 Supplement Table 4D (AWC, February 2024 printing), read', status: 'verified' };
const g = (name, Fb, Fv, Fcp, Fc, E, Emin, G, more = {}) => ({ name, Fb, Fv, Fcp, Fc, E, Emin, G, source: NDS, status: 'verified', ...more });
export const GRADES = {
  sawn: {
    DFSS: g('Douglas fir, Select Structural', 1500, 180, 625, 1700, 1.9e6, 690000, 0.5), DF1: g('Douglas fir, No. 1', 1000, 180, 625, 1500, 1.7e6, 620000, 0.5), DF2: g('Douglas fir, No. 2', 900, 180, 625, 1350, 1.6e6, 580000, 0.5),
    HF2: g('Hem-fir, No. 2', 850, 150, 405, 1300, 1.3e6, 470000, 0.43), SPF2: g('Spruce-pine-fir, No. 2', 875, 135, 425, 1150, 1.4e6, 510000, 0.42),
  },
  // 5 in and thicker. A beam and a post of the same grade have values of their own (as: 'post')
  timber: { TDF1: g('Douglas fir timber, No. 1', 1350, 170, 625, 925, 1.6e6, 580000, 0.5, { post: { Fb: 1200, Fc: 1000 }, ...T4D }), TDF2: g('Douglas fir timber, No. 2', 875, 170, 625, 600, 1.3e6, 470000, 0.5, { post: { Fb: 750, Fc: 700 }, ...T4D }) },
  glulam: {
    GL24: g('Glulam 24F-1.8E, Douglas fir', 2400, 265, 650, 1600, 1.8e6, 850000, 0.5, { FbNeg: 1450, Estiff: 950000, source: 'NDS 2018 Supplement Table 5A, class 24F-1.8E, read. Bent over a support it holds 1,450: some layups hold 1,850, and have to be asked for' }),
    GL20: g('Glulam 20F-1.5E', 2000, 195, 425, 925, 1.5e6, 630000, 0.41, { FbNeg: 1100, Estiff: 790000, source: 'NDS 2018 Supplement Table 5A, class 20F-1.5E, read' }),
  },
  lvl: { LVL20: g('Laminated veneer 2.0E', 2600, 285, 750, 2510, 2.0e6, 1016535, 0.5, { cv: 0.136, source: 'Weyerhaeuser TJ-9005 (March 2026), 2.0E Microllam LVL, read. Other makers differ a little', status: 'verified' }) },
  steel: { A992: { name: 'Steel A992', Fy: 50000, Fu: 65000, source: 'ASTM A992', status: RECALL }, A36: { name: 'Steel A36', Fy: 36000, Fu: 58000, source: 'ASTM A36', status: RECALL }, A500C: { name: 'Steel A500 Grade C, tube', Fy: 50000, Fu: 62000, source: 'ASTM A500 Grade C, rectangular', status: RECALL } },
  concrete: { C3: { name: 'Concrete 3,000 psi', fc: 3000, fy: 60000, source: 'Its strength is its name. Grade 60 bars: 60,000 psi, as in the StructurePoint examples that were read', status: 'verified' }, C4: { name: 'Concrete 4,000 psi', fc: 4000, fy: 60000, source: 'Its strength is its name. Grade 60 bars: 60,000 psi, as in the StructurePoint examples that were read', status: 'verified' }, C5: { name: 'Concrete 5,000 psi', fc: 5000, fy: 60000, source: 'Its strength is its name. Grade 60 bars: 60,000 psi, as in the StructurePoint examples that were read', status: 'verified' } },
};
GRADES.built = GRADES.sawn;
export const MATS = { sawn: 'Solid wood', built: 'Built-up wood', timber: 'Heavy timber', glulam: 'Glued laminated wood', lvl: 'Laminated veneer wood', steel: 'Steel', concrete: 'Concrete with bars' };
export const WOODS = ['sawn', 'built', 'timber', 'glulam', 'lvl'], isWood = (sec) => WOODS.includes(sec?.mat);
// sizes one can buy (inches): the depth steps through these when it is pulled; any other may be typed
export const SIZES = {
  sawn: { b: [1.5, 2.5, 3.5], d: [3.5, 5.5, 7.25, 9.25, 11.25] }, built: { b: [1.5], d: [3.5, 5.5, 7.25, 9.25, 11.25] }, timber: { b: [5.5, 7.5, 9.5], d: [5.5, 7.5, 9.5, 11.5, 13.5, 15.5] },
  glulam: { b: [3.125, 3.5, 5.125, 5.5, 6.75, 8.75], d: Array.from({ length: 24 }, (_, i) => 6 + i * 1.5) }, lvl: { b: [1.75], d: [5.5, 7.25, 9.25, 9.5, 11.25, 11.875, 14, 16, 18] }, concrete: { b: [8, 10, 12, 14, 16, 18, 20, 24], d: Array.from({ length: 21 }, (_, i) => 8 + i * 2) },
};
export const steelList = (k) => Object.values(STEEL).filter((s) => s.k === k).sort((a, b) => a.d - b.d || a.wt - b.wt);
// by depth, the lightest of each: what a pull steps through
export const steelSteps = (name) => { const s = STEEL[name]; if (!s) return []; const L = steelList(s.k), wide = s.bf ?? s.b, out = new Map(); for (const q of L) { const r = Math.round(q.d), far = Math.abs((q.bf ?? q.b) - wide), h = out.get(r); if (far > wide * 0.3) continue; if (!h || far < h.far - 0.4 || (far < h.far + 0.4 && q.wt < h.q.wt)) out.set(r, { q, far }); } return [...out.values()].map((x) => x.q); };
export const widthOf = (sec) => (sec.mat === 'steel' ? STEEL[sec.name]?.bf ?? STEEL[sec.name]?.b ?? 0 : sec.round ? sec.d : sec.b * (sec.n || 1)), depthOf = (sec) => (sec.mat === 'steel' ? STEEL[sec.name]?.d ?? 0 : sec.d);
export const gradeOf = (sec) => GRADES[sec.mat]?.[sec.grade];
// how much strength is left where wood stays wet: over 19 in 100 of water, 16 for glulam (NDS 2018 Supplement Tables 4A, 4D and 5A, read)
const WET = { sawn: { Fb: 0.85, Fv: 0.97, Fcp: 0.67, Fc: 0.8, E: 0.9 }, timber: { Fb: 1, Fv: 1, Fcp: 0.67, Fc: 0.91, E: 1 }, glulam: { Fb: 0.8, Fv: 0.875, Fcp: 0.53, Fc: 0.73, E: 0.833 } };
const WOOD_LB = 62.4, STEEL_LB = 490, CONC_LB = 150;      // lb a cubic foot: water, that a wood's G is counted by (with 15 in 100 of moisture on top); steel; reinforced concrete, normal weight
export const DENSITY = { water: WOOD_LB, steel: STEEL_LB, concrete: CONC_LB };
export const secSay = (sec) => {      // what is wrong with it, or null
  if (!sec || !MATS[sec.mat]) return 'it has no material'; if (!gradeOf(sec)) return 'its grade is not known'; if (sec.wet && sec.mat === 'lvl') return 'laminated veneer wood is not made for wet places'; if (sec.mat === 'steel') return STEEL[sec.name] ? null : `there is no steel shape called ${sec.name}`;
  if (!(sec.d >= 1 && sec.d <= 120)) return 'its depth has to be from 1 to 120 in'; if (!sec.round && !(sec.b >= 0.5 && sec.b <= 120)) return 'its width has to be from half an inch to 120 in'; if ((sec.n || 1) !== Math.round(sec.n || 1) || (sec.n || 1) < 1 || sec.n > 8) return 'it can have 1 to 8 plies';
  if (sec.mat === 'concrete') { const B = sec.bars || {}; for (const k of ['bot', 'top', 'tie']) if (B[k] && !BARS[B[k][k === 'tie' ? 0 : 1]]) return 'a bar has to be size 3 to 11'; for (const k of ['bot', 'top']) if (B[k] && !fits(sec, B[k])) return `${B[k][0]} bars of size ${B[k][1]} do not fit side by side in ${sec.b} in`; if (sec.d - (B.cover ?? 1.5) * 2 < 3) return 'it is too shallow for its bars'; } return null;
};
// bars side by side with at least an inch, or their own width, between them (ACI 318-19 25.2.1)
const fits = (sec, [n, k]) => { const [w] = BARS[k], c = sec.bars.cover ?? 1.5, t = sec.bars.tie ? BARS[sec.bars.tie[0]][0] : 0; return sec.round || n < 2 || n * w + (n - 1) * Math.max(1, w) <= sec.b - 2 * (c + t) + 1e-6; };
// The numbers a check needs. post: used as a post
const SMALL = new Map();
export function propsOf(sec, post = false) {
  const key = JSON.stringify([sec, post]); if (SMALL.has(key)) return SMALL.get(key); const say = secSay(sec); if (say) return { say }; const G = gradeOf(sec); let P;
  if (sec.mat === 'steel') { const s = STEEL[sec.name]; P = { kind: 'steel', s, d: s.d, b: s.bf ?? s.b, A: s.A, I: s.Ix, E: 29e6, w: s.wt / 12, Fy: G.Fy }; }
  else if (sec.mat === 'concrete') {
    const A = sec.round ? (Math.PI * sec.d ** 2) / 4 : sec.b * sec.d, B = { cover: 1.5, ...sec.bars }, tie = B.tie ? BARS[B.tie[0]][0] : 0, side = (q) => (q ? { As: q[0] * BARS[q[1]][1], d: sec.d - B.cover - tie - BARS[q[1]][0] / 2 } : null); P = { kind: 'concrete', d: sec.d, b: sec.round ? sec.d : sec.b, A, I: sec.round ? (Math.PI * sec.d ** 4) / 64 : (sec.b * sec.d ** 3) / 12, w: (A * CONC_LB) / 144 / 12, fc: G.fc, fy: G.fy, bot: side(B.bot), top: side(B.top), rods: barsAt({ ...sec, bars: B }).map(([x, y], i) => ({ x: sec.round ? x + sec.d / 2 : x + sec.b / 2, y: -y, As: BARS[(sec.round || i < (B.bot?.[0] || 0) ? B.bot : B.top)[1]][1] })), Av: B.tie ? 2 * BARS[B.tie[0]][1] : 0, s: B.tie ? B.tie[1] : 0 };
  } else {
    const b = widthOf(sec), d = sec.d, r = sec.round ? { A: (Math.PI * d * d) / 4, S: (Math.PI * d ** 3) / 32, I: (Math.PI * d ** 4) / 64, b: d * Math.sqrt(Math.PI) / 2, d: d * Math.sqrt(Math.PI) / 2 } : rect(b, d), v = { ...G, ...(post ? G.post : {}) }, f = {};
    if (sec.mat === 'sawn' || sec.mat === 'built') { const th = sec.b, i = d <= 3.5 ? 0 : d <= 4.5 ? 1 : d <= 5.5 ? 2 : d <= 7.25 ? 3 : d <= 9.25 ? 4 : d <= 11.25 ? 5 : 6; f.CF = [1.5, 1.4, 1.3, th >= 3.5 ? 1.3 : 1.2, th >= 3.5 ? 1.2 : 1.1, th >= 3.5 ? 1.1 : 1, th >= 3.5 ? 1 : 0.9][i]; f.CFc = [1.15, 1.1, 1.1, 1.05, 1, 1, 0.9][i]; } else if (sec.mat === 'timber' && d > 12) f.CF = (12 / d) ** (1 / 9);
    if (sec.wet) { const W = WET[sec.mat] || WET.sawn; for (const k of ['Fb', 'FbNeg', 'Fv', 'Fcp', 'Fc', 'E', 'Emin', 'Estiff']) if (v[k]) { const m = W[{ FbNeg: 'Fb', Emin: 'E', Estiff: 'E' }[k] || k]; v[k] *= W === WET.sawn && ((k === 'Fb' && v.Fb * (f.CF || 1) <= 1150) || (k === 'Fc' && v.Fc * (f.CFc || 1) <= 750)) ? 1 : m; } }
    if (sec.mat === 'built' && (sec.n || 1) >= 3) f.Cr = 1.15; if (sec.mat === 'lvl') f.CF = Math.min(1.147, (12 / d) ** v.cv); P = { kind: 'wood', ...r, E: v.E, v, f, w: (r.A * G.G * 1.15 * WOOD_LB) / 144 / 12, sawn: sec.mat !== 'glulam' && sec.mat !== 'lvl' };
  }
  if (SMALL.size > 500) SMALL.clear(); SMALL.set(key, P); return P;
}
// Glued wood bent sideways to a curve: its layers stand on edge, so other values of the same table count (Fby, Fvy, Fcy, Ey), less by how tight it is bent: Cc, NDS 5.3.8. LAYER: thin layers, as they are made for curves
const ONEDGE = { GL24: { Fb: 1450, Fv: 230, Fcp: 560, E: 1.6e6, Emin: 850000 }, GL20: { Fb: 800, Fv: 170, Fcp: 315, E: 1.2e6, Emin: 630000 } }, LAYER = 0.75; export const TIGHT = RULES.bentLayer.value * LAYER;
// k: 1 / radius, in inches. What it is made of has to be bendable, and to hold when it is twisted: glued wood or a steel tube
export const bends = (sec) => sec.mat === 'glulam' || (sec.mat === 'steel' && STEEL[sec.name]?.k === 'HSS');
export function bentProps(sec, k) {
  const P = propsOf(sec); if (P.say) return P; const R = 1 / Math.abs(k); if (!bends(sec)) return { say: sec.mat === 'steel' ? 'open steel shapes twist too easily for a curve, and that is not worked out here. Take a square or rectangular tube' : sec.mat === 'concrete' ? 'a curved concrete beam cannot be worked out here yet. Take glued wood or a steel tube' : 'solid wood is not made to a curve. Take glued wood or a steel tube' };
  if (P.kind === 'steel') return { ...P, GJ: 11.2e6 * P.s.J }; if (R < TIGHT) return { say: `glued wood cannot be bent this tight: with layers ¾ in thick its radius has to be at least ${Math.ceil(TIGHT / 12 * 10) / 10} ft. Take a steel tube` }; const v = { ...P.v, ...ONEDGE[sec.grade], FbNeg: null }, W = sec.wet ? WET.glulam : null; if (W) for (const q of ['Fb', 'Fv', 'Fcp', 'E', 'Emin']) v[q] *= W[q === 'Emin' ? 'E' : q];
  v.Fb *= 1 - RULES.bentLess.value * (LAYER / R) ** 2; return { ...P, v, E: v.E, edge: true, GJ: (v.E / 16) * twistJ(P.b, P.d) };
}
const num = (x) => { const w = Math.floor(x + 1e-6), f = Math.round((x - w) * 16); if (!f) return String(w); if (f === 16) return String(w + 1); let a = f, b = 16; while (a % 2 === 0) { a /= 2; b /= 2; } return `${w ? w + ' ' : ''}${a}/${b}`; };
const NOMINAL = { 1.5: 2, 2.5: 3, 3.5: 4, 5.5: 6, 7.25: 8, 9.25: 10, 11.25: 12 };
export function secName(sec) {
  if (sec.mat === 'steel') return sec.name.replace(/(\d)\/(\d+\/\d)/g, '$1 $2').replace(/X/g, ' × ').replace(/^(HSS|[WCL])/, '$1 '); if (sec.mat === 'concrete') return sec.round ? `${num(sec.d)} in round concrete` : `${num(sec.b)} × ${num(sec.d)} in concrete`; if (sec.round) return `${num(sec.d)} in round post`;
  const n = sec.n || 1, nom = (sec.mat === 'sawn' || sec.mat === 'built') && NOMINAL[sec.b] && NOMINAL[sec.d] ? `${NOMINAL[sec.b]}×${NOMINAL[sec.d]}` : `${num(sec.b)} × ${num(sec.d)} in`; return `${n > 1 ? `${n} plies of ` : ''}${nom}${sec.mat === 'glulam' ? ' glulam' : sec.mat === 'lvl' ? ' veneer' : sec.mat === 'timber' ? ' timber' : ''}`;
}
// its outline, seen along it: rings in inches, [across, up] from the middle of its top (a beam) — holes the other way round. ply: each ply is a ring of its own
export function outlineOf(sec) {
  if (sec.mat !== 'steel') { if (sec.round) return [Array.from({ length: 32 }, (_, i) => { const a = (i * Math.PI) / 16; return [(Math.cos(a) * sec.d) / 2, (Math.sin(a) * sec.d) / 2 - sec.d / 2]; })]; const n = sec.n || 1, W = sec.b * n, gap = n > 1 ? 0.03 : 0; return Array.from({ length: n }, (_, i) => box(-W / 2 + i * sec.b + (i ? gap / 2 : 0), -sec.d, -W / 2 + (i + 1) * sec.b - (i < n - 1 ? gap / 2 : 0), 0)); }
  const s = STEEL[sec.name], d = s.d; if (s.k === 'HSS') return [box(-s.b / 2, -d, s.b / 2, 0), box(-s.b / 2 + s.t, -d + s.t, s.b / 2 - s.t, -s.t).reverse()]; const w = s.bf / 2, tw = s.tw / 2, tf = s.tf;
  if (s.k === 'L') return [[[-s.b / 2, -d], [s.b / 2, -d], [s.b / 2, -d + s.t], [-s.b / 2 + s.t, -d + s.t], [-s.b / 2 + s.t, 0], [-s.b / 2, 0]]]; if (s.k === 'C') return [[[-w, -d], [w, -d], [w, -d + tf], [-w + s.tw, -d + tf], [-w + s.tw, -tf], [w, -tf], [w, 0], [-w, 0]]];
  return [[[-w, -d], [w, -d], [w, -d + tf], [tw, -d + tf], [tw, -tf], [w, -tf], [w, 0], [-w, 0], [-w, -tf], [-tw, -tf], [-tw, -d + tf], [-w, -d + tf]]];
}
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// where the bars are: [[across, up from the top, radius]...]
export function barsAt(sec) { const B = sec.bars; if (sec.mat !== 'concrete' || !B) return []; const t = B.tie ? BARS[B.tie[0]][0] : 0, c = (B.cover ?? 1.5) + t, out = []; if (sec.round) { const q = B.bot; if (q) { const r = BARS[q[1]][0] / 2; for (let i = 0; i < q[0]; i++) { const a = (i / q[0]) * 2 * Math.PI, R = sec.d / 2 - c - r; out.push([Math.cos(a) * R, Math.sin(a) * R - sec.d / 2, r]); } } return out; } for (const k of ['bot', 'top']) if (B[k]) { const [n, z] = B[k], r = BARS[z][0] / 2, w = sec.b - 2 * (c + r); for (let i = 0; i < n; i++) out.push([n > 1 ? -w / 2 + (w * i) / (n - 1) : 0, k === 'bot' ? -sec.d + c + r : -c - r, r]); } return out; }
export { STEEL, BARS, num };
