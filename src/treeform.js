// treeform.js: how a tree grows (2026-12-24). Pure geometry, no page. A tree is a trunk that forks, limbs that thin out as they part, and leaves on the last twigs.
// The limbs grow towards the places where there is light (space colonisation: Runions, Lane, Prusinkiewicz 2007), so they fill the crown and never the room beside it:
// where a floor, a wall or a stair stands there is no light, and the tree grows round it. The same piece always grows the same tree: its seed comes from its id.
//   grow({ kind, r, h, seed, free }) -> { limbs: [[[x, y, z, r]...]...], leaves: [{ p, d, n, s, c }...], leaf, bark, tint, h }
// Feet. x and z in the plan, y up, the foot of the trunk at 0,0,0. free(x, y, z): may it grow there? Sizes and habits are typical ones, not surveyed.
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dice = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// egg: how the crown swells from its foot (0) to its top (1): widest at a / (a + b)
const egg = (a, b) => { const top = (a / (a + b)) ** a * (b / (a + b)) ** b; return (u) => (u <= 0 || u >= 1 ? 0 : u ** a * (1 - u) ** b / top); };

// tall: height for a crown one foot wide; foot: where the crown begins; stems; lean of the stems, degrees; up: how much it strives upwards; clumps: how the leaves gather, few = airy; tuft: leaves at a twig
export const HABITS = {
  broad: { tall: 0.95, foot: 0.24, form: egg(0.5, 0.5), stems: 1, up: 0.16, clumps: 60, leaf: 'oval', size: 3.6, tuft: 4, tint: [0x5d7d3b, 0x7b9a4c], bark: 0x6a5b4c },
  round: { tall: 1, foot: 0.28, form: egg(0.5, 0.5), stems: 1, up: 0.2, clumps: 90, leaf: 'oval', size: 3, tuft: 4, tint: [0x4f7238, 0x6e9047], bark: 0x6f6254 },
  maple: { tall: 1.05, foot: 0.2, form: egg(0.5, 0.6), stems: 1, up: 0.22, clumps: 64, leaf: 'palm5', size: 4.4, tuft: 3, tint: [0x557c33, 0x7fa347], bark: 0x74675a },
  acer: { tall: 1.3, foot: 0.15, form: egg(0.62, 0.5), stems: 3, lean: 26, up: 0.34, light: 2600, slim: 0.72, clumps: 70, leaf: 'palm7', size: 2.3, tuft: 20, spread: 2.6, tint: [0x24431d, 0x7c9a48], bark: 0x55463a },
  linden: { tall: 1.25, foot: 0.18, form: egg(0.32, 0.75), stems: 1, up: 0.26, clumps: 90, leaf: 'oval', size: 3.6, tuft: 4, tint: [0x58803a, 0x7ea34c], bark: 0x6f6458 },
  multi: { tall: 1.35, foot: 0.2, form: egg(0.6, 0.5), stems: 4, lean: 17, up: 0.36, clumps: 50, leaf: 'oval', size: 2.4, tuft: 4, tint: [0x64893d, 0x8bad55], bark: 0xcac3b8 },
  olive: { tall: 0.95, foot: 0.26, form: egg(0.5, 0.5), stems: 2, lean: 22, up: 0.12, clumps: 34, leaf: 'thin', size: 2.6, tuft: 6, tint: [0x7f8f6c, 0xa3ad8d], bark: 0x7d7468 },
  flowering: { tall: 0.95, foot: 0.24, form: egg(0.6, 0.45), stems: 1, up: 0.16, clumps: 46, leaf: 'flower', size: 1.9, tuft: 6, tint: [0xe9c4cb, 0xf6e6e6], bark: 0x5e4c44 },
  bare: { tall: 1, foot: 0.24, form: egg(0.55, 0.5), stems: 1, up: 0.24, clumps: 80, leaf: null, tint: [0, 0], bark: 0x66594c },
  willow: { tall: 0.9, foot: 0.3, form: egg(0.6, 0.35), stems: 1, up: 0.2, clumps: 40, leaf: 'thin', size: 4, tuft: 3, weep: 0.62, tint: [0x7f9a45, 0xa5b963], bark: 0x6d6152 },
  shrub: { tall: 0.85, foot: 0, form: egg(0.4, 0.5), stems: 5, lean: 34, up: 0.1, clumps: 26, leaf: 'oval', size: 1.8, tuft: 5, tint: [0x4d6e37, 0x6f8f4a], bark: 0x6a5b4c },
  conifer: { tall: 2.1, leaf: 'needle', size: 5, tint: [0x35543a, 0x4c6d49], bark: 0x5f4f42 }, cypress: { tall: 7, leaf: 'needle', size: 4, tint: [0x36512f, 0x4d6a3e], bark: 0x6d6152 },
  palm: { tall: 1.7, leaf: 'blade', size: 22, tint: [0x55793c, 0x7b9a50], bark: 0x857866 }, hedge: { tall: 1, leaf: 'oval', size: 1.7, tint: [0x45662f, 0x638341], bark: 0x5f5144 },
  grass: { tall: 1.1, leaf: 'blade', size: 30, tint: [0x8a9a55, 0xb0b374], bark: 0x7d7d50 }, agave: { tall: 0.75, leaf: 'spear', size: 20, tint: [0x7c9484, 0x9bb0a0], bark: 0x7c9484 },
};
const MOST = 15000;      // leaves; a bigger tree has bigger ones, so that it is as dense
export const habitOf = (opt = {}) => HABITS[opt.grow] || HABITS[opt.kind] || HABITS.broad;
// how high one of this kind stands with a crown this wide, feet
export const usualHeight = (opt, wide) => { const H = habitOf(opt); return clamp(H.tall * wide, 0.8, 90); };

// habit: a habit of its own instead of one of the list (plantgrow.js); cover: how thick its leaves lie over it, each no smaller than it really is
export function grow({ kind, r, h, seed = 7, free = null, d = null, habit = null }) {
  const H = habit || HABITS[kind] || HABITS.broad, g = dice(seed), out = { limbs: [], leaves: [], leaf: H.leaf, bark: H.bark, tint: H.tint, h }, may = free || (() => true);
  const other = habit ? null : { conifer, cypress, palm, hedge, grass, agave }[kind]; if (other) { other(out, { r, h, g, H, may, d: d ?? r }); return out; }
  // ---- where there is light: places in clumps inside the crown, more of them towards its outside
  const y0 = H.foot * h, ch = h - y0, N = H.light || 1500, D = H.step ? clamp(Math.max(h, r) / H.step, 0.015, 2) : clamp(h / 52, 0.05, 1), A = [], C = [];
  for (let i = 0; i < H.clumps * 6 && C.length < H.clumps; i++) { const u = 0.04 + 0.94 * g(), a = g() * TAU, q = r * H.form(u) * Math.pow(g(), 0.42), c = [q * Math.cos(a), y0 + u * ch, q * Math.sin(a)]; if (C.every((b) => len(sub(b, c)) > r * 0.13)) C.push(c); }
  const wide = 0.62 * r * Math.pow(C.length, -1 / 3) + 0.05 * r; for (let i = 0; i < N * 3 && A.length < N; i++) { const c = C[Math.floor(g() * C.length)], n = () => (g() + g() + g() - 1.5) * 1.15, p = [c[0] + n() * wide, c[1] + n() * wide * 0.72, c[2] + n() * wide], u = (p[1] - y0) / ch; if (u < 0 || u > 1 || Math.hypot(p[0], p[2]) > r * (0.12 + 0.9 * H.form(clamp(u, 0.02, 0.98))) || !may(...p)) continue; A.push({ p, i: -1, l: Infinity }); }
  // ---- the stems, up to where the crown begins
  const P = [], put = (p, up) => P.push({ p, up, kids: 0 }) - 1, turn = g() * TAU, low = H.stems > 1 ? 0.05 * h : 0; let foot = put([0, 0, 0], -1); if (low) for (let y = D; y < low; y += D) foot = put([(g() - 0.5) * 0.05 * D, y, (g() - 0.5) * 0.05 * D], P.length - 1);
  for (let s = 0; s < H.stems; s++) {
    const az = turn + (s / H.stems) * TAU + (g() - 0.5) * 0.7, lean = ((H.lean || 3) * (0.55 + 0.7 * g())) * Math.PI / 180, reach = s ? 0.5 + 0.35 * g() : 0.72; let at = foot, v = [Math.sin(lean) * Math.cos(az), Math.cos(lean), Math.sin(lean) * Math.sin(az)]; const bend = (g() - 0.5) * 0.05;
    for (let y = 0; y < reach * h * (H.stems > 1 ? 0.62 : 0.6) && y < h; y += D) { v = unit([v[0] * 0.985 + (g() - 0.5) * 0.09 - Math.sin(az) * bend, v[1] + 0.012, v[2] * 0.985 + (g() - 0.5) * 0.09 + Math.cos(az) * bend]); const p = add(P[at].p, v, D); if (!may(...p)) break; at = put(p, at); }
  }
  // ---- the limbs: every place of light draws the nearest twig a step nearer, and is used up when one comes there
  const near = (from) => { for (const a of A) for (let i = from; i < P.length; i++) { const q = P[i].p, l = (q[0] - a.p[0]) ** 2 + (q[1] - a.p[1]) ** 2 + (q[2] - a.p[2]) ** 2; if (l < a.l) { a.l = l; a.i = i; } } }; near(0);
  const see = (h * 0.42) ** 2, kill = (D * 1.9) ** 2; let from = 0;
  for (let round = 0; round < 160 && A.length && P.length < 5200; round++) {
    const pull = new Map(); for (const a of A) if (a.l < see) { const q = pull.get(a.i) || pull.set(a.i, [0, 0, 0]).get(a.i), e = unit(sub(a.p, P[a.i].p)); q[0] += e[0]; q[1] += e[1]; q[2] += e[2]; } if (!pull.size) break; from = P.length;
    for (const [i, q] of pull) { if (P[i].kids > 3) continue; const was = P[i].up >= 0 ? unit(sub(P[i].p, P[P[i].up].p)) : [0, 1, 0], v = unit(add(add(add(unit(q), was, 0.55), [0, 1, 0], H.up), [g() - 0.5, g() - 0.5, g() - 0.5], 0.34)), p = add(P[i].p, v, D); if (!may(...p) || p[1] < 0.02) continue; P[i].kids++; put(p, i); }
    if (P.length === from) break; near(from); for (let k = A.length - 1; k >= 0; k--) if (A[k].l < kill) { A[k] = A[A.length - 1]; A.pop(); }
    // one that nobody can reach any nearer is let go
    if (round % 12 === 11) for (let k = A.length - 1; k >= 0; k--) if (P[A[k].i].kids > 3) { A[k] = A[A.length - 1]; A.pop(); }
  }
  // ---- weeping: long thin strands that hang from the ends
  if (H.weep) { const ends = P.map((q, i) => i).filter((i) => !P[i].kids && P[i].p[1] > h * 0.34); for (const i of ends) { let at = i; const v0 = unit([P[i].p[0], 0, P[i].p[2]]), l = H.weep * P[i].p[1] * (0.55 + 0.6 * g()); for (let s = 0; s < l; s += D * 1.4) { const p = add(P[at].p, unit([v0[0] * 0.5 * Math.exp(-s), -1 + 0.9 * Math.exp(-s * 1.6), v0[2] * 0.5 * Math.exp(-s)]), D * 1.4); if (p[1] < 0.8 || !may(...p)) break; P[at].kids++; at = put(p, at); } } }
  // ---- how thick: what a limb carries on is what its branches carry together
  const n = P.length, w = new Float64Array(n), E = 2.35, deep = new Int32Array(n), heir = new Int32Array(n).fill(-1); for (let i = n - 1; i >= 0; i--) { if (!w[i]) w[i] = 1; const u = P[i].up; if (u >= 0) { w[u] += w[i]; deep[u] = Math.max(deep[u], deep[i] + 1); if (heir[u] < 0 || w[i] > w[heir[u]]) heir[u] = i; } }
  const thick = clamp(h * 0.017 * (H.slim || 1) * (H.stems > 1 ? 1.12 : 1), 0.03, 1.6), thin = clamp(h * 0.0007, 0.004, 0.018), k = (thick - thin) / (w[0] ** (1 / E) - 1 || 1), rad = (i) => thin + k * (w[i] ** (1 / E) - 1), flare = (y) => 1 + 0.42 * Math.exp(-y / (thick * 1.9));
  // a limb is one line from where it parts to its end; two passes take the corners out of it
  const seen = new Uint8Array(n); for (let i = 0; i < n; i++) { if (seen[i]) continue; const L = []; if (P[i].up >= 0) L.push(P[i].up); for (let j = i; j >= 0; j = heir[j]) { seen[j] = 1; L.push(j); } let Q = L.map((j) => P[j].p); for (let t = 0; t < 2; t++) Q = Q.map((p, m) => (m && m < Q.length - 1 ? [0, 1, 2].map((c) => 0.25 * Q[m - 1][c] + 0.5 * p[c] + 0.25 * Q[m + 1][c]) : p)); L.forEach((j, m) => { if (m && m < L.length - 1) P[j].q = Q[m]; }); if (Q.length > 1) out.limbs.push(Q.map((p, m) => [...p, (m || L.length < 2 ? rad(L[m]) : Math.min(rad(L[0]), rad(L[1]) * 1.15)) * (P[L[0]].up < 0 || L[0] === 0 ? flare(p[1]) : 1)])); }
  // ---- the leaves, on the last twigs, turned to the light and hanging a little
  if (H.leaf) {
    const T = []; for (let i = 1; i < n; i++) if (deep[i] < (H.near ?? (H.weep ? 9 : 4)) && P[i].p[1] > y0 * 0.7) T.push(i); if (H.cover && T.length) { const N0 = (H.cover * 3.4 * Math.PI * r * (0.5 * ch + 0.3 * r)) / (H.leafArea * H.real ** 2), N1 = clamp(N0, 60, H.most || 9000); H.size = 12 * H.real * Math.sqrt(Math.max(1, N0 / N1)) / clamp(Math.sqrt((r * h) / (H.stems > 1 ? 130 : 190)), 0.55, 2.6); H.tuft = Math.ceil(N1 / T.length); H.keep = N1 / (T.length * H.tuft); }
    const want = T.length * H.tuft, take = H.keep ?? Math.min(1, MOST / want), size = (H.size / 12) * clamp(Math.sqrt((r * h) / (H.stems > 1 ? 130 : 190)), 0.55, 2.6) / Math.sqrt(H.keep ? 1 : take);
    for (const i of T) { const q = P[i].q || P[i].p, along = unit(sub(q, P[P[i].up].q || P[P[i].up].p)), a0 = g() * TAU, lit = clamp(0.6 * (q[1] - y0) / ch + 0.4 * Math.hypot(q[0], q[2]) / r, 0, 1); for (let m = 0; m < H.tuft; m++) { if (g() > take) continue; leafOn(out, q, along, a0 + m * 2.4, size * (0.7 + 0.55 * g()), g, D, H, deep[i] === 0 && !m, lit, may); } }
  }
  return out;
}
// one leaf at a twig: a little away from it, its face towards the sky
function leafOn(out, q, along, a, s, g, D, H, last, lit = 0.5, may = () => true) {      // lit: how near the light it hangs, 0 deep in the crown, 1 at its top and outside; may: where there is room
  const side = unit(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [along[2], 0, -along[0]]), up = [along[1] * side[2] - along[2] * side[1], along[2] * side[0] - along[0] * side[2], along[0] * side[1] - along[1] * side[0]];
  const o = last ? along : add(add([0, 0, 0], side, Math.cos(a)), up, Math.sin(a)), hang = H.weep ? 0.9 : 0.34, d = unit(add(add(o, along, 0.55), [g() - 0.5, -hang - g() * 0.4, g() - 0.5], 0.8)); let n = [0.5 * (g() - 0.5) + d[0] * 0.2, 1, 0.5 * (g() - 0.5) + d[2] * 0.2]; const f = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; n = unit(add(n, d, -f)); if (!Number.isFinite(n[0])) n = side;
  const on = add(q, along, D * (g() - 0.5)), far = (H.spread || 0) * g(), fits = (p) => may(...p) && may(...add(p, d, s)), p = [far, 0].map((k) => add(on, d, s * (0.25 + k))).find(fits); const c = 0.02 + 0.5 * g(); if (!p) return;      // no room for it: it does not grow there
  out.leaves.push({ p, d, n, s, c: clamp(c + 0.42 * lit + (last ? 0.12 : 0), 0, 1) });
}
const leaf = (out, p, d, n, s, c) => { d = unit(d); const f = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; out.leaves.push({ p, d, n: unit(add(n, d, -f)), s, c }); };

// ---------- those that are built another way ----------
function conifer(out, { r, h, g, may }) {      // one straight stem, whorls of level limbs that grow shorter towards the top, sprays of needles along each
  const T = clamp(h * 0.013, 0.05, 1), y0 = h * 0.07, trunk = []; for (let i = 0; i <= 24; i++) { const y = (h * i) / 24; if (i && !may(0, y, 0)) break; trunk.push([0, y, 0, T * (1 - 0.95 * i / 24) * (1 + 0.35 * Math.exp(-y / T / 2))]); } out.limbs.push(trunk); const top = trunk[trunk.length - 1][1], rows = clamp(Math.round(h * 1.7), 14, 46); let a0 = g() * TAU;
  for (let i = 0; i < rows; i++) { const u = i / rows, y = y0 + (h * 0.97 - y0) * u, R = r * Math.pow(1 - u, 0.85) * (0.9 + 0.16 * g()), n = Math.max(5, Math.round(9 - 4 * u)); if (y > top) break; a0 += 0.7;
    for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU + (g() - 0.5) * 0.3, L = [], R1 = R * (0.8 + 0.25 * g()), m = Math.max(3, Math.round(R1 / (h * 0.02))); for (let j = 0; j <= m; j++) { const t = j / m, p = [Math.cos(a) * R1 * t, y - R1 * (0.36 * t - 0.2 * t * t) + 0.02, Math.sin(a) * R1 * t]; if (j && !may(...p)) break; L.push([...p, T * 0.22 * (1 - u * 0.6) * (1 - 0.85 * t)]); } if (L.length < 2) continue; out.limbs.push(L);
      for (let j = 0; j < L.length; j++) for (const s of [-1, 1]) for (let q = 0; q < 2; q++) { const t = j / m; if (t < 0.12) continue; const w = [Math.cos(a) + s * 0.8 * -Math.sin(a), -0.28 - 0.3 * g(), Math.sin(a) + s * 0.8 * Math.cos(a)]; leaf(out, L[j].slice(0, 3), w, [0.2 * (g() - 0.5), 1, 0.2 * (g() - 0.5)], clamp(R1 * 0.34 * (1.15 - 0.5 * t), h * 0.022, h * 0.075) * (0.8 + 0.4 * g()), g()); } } }
  for (let i = 0; i < 14; i++) leaf(out, [0, top * (0.93 + 0.065 * i / 14), 0], [Math.cos(i * 2.4), 1.1, Math.sin(i * 2.4)], [0, 0.2, 1], h * 0.035, g());
}
function cypress(out, { r, h, g, may }) {      // a narrow flame: a stem, and sprays that all point up, close together
  const f = egg(0.3, 0.55), T = clamp(h * 0.01, 0.05, 0.6), L = []; for (let i = 0; i <= 16; i++) { const y = (h * 0.97 * i) / 16; if (i && !may(0, y, 0)) break; L.push([0, y, 0, T * (1 - 0.9 * i / 16)]); } out.limbs.push(L);
  for (let i = 0; i < 4200; i++) { const u = 0.015 + 0.98 * Math.pow(g(), 0.9), a = g() * TAU, q = r * f(clamp(u, 0.03, 0.99)) * (0.72 + 0.3 * g()), p = [q * Math.cos(a), u * h, q * Math.sin(a)]; if (!may(...p)) continue; leaf(out, add(p, [0, 1, 0], -h * 0.012), [Math.cos(a) * 0.28 + 0.2 * (g() - 0.5), 1, Math.sin(a) * 0.28 + 0.2 * (g() - 0.5)], [Math.cos(a), 0.2, Math.sin(a)], h * 0.028 * (0.8 + 0.5 * g()), g()); }
}
function palm(out, { r, h, g, H, may }) {      // one stem, a little bent, and a head of fronds that arch over
  const lean = (g() - 0.5) * 0.12 * h, az = g() * TAU, T = clamp(h * 0.014, 0.18, 0.8), hh = h - r * 0.42, L = []; for (let i = 0; i <= 22; i++) { const t = i / 22, p = [Math.cos(az) * lean * t * t, hh * t, Math.sin(az) * lean * t * t]; if (i && !may(...p)) break; L.push([...p, T * (1.12 - 0.35 * t) * (1 + 0.4 * Math.exp(-t * 30)) * (i % 2 ? 0.96 : 1.02)]); } out.limbs.push(L); const top = L[L.length - 1];
  for (let k = 0; k < 24; k++) { const a = k * 2.4 + 0.2 * g(), rise = 1.15 - 1.5 * (k / 24), R = r * (0.88 + 0.16 * g()), F = []; for (let j = 0; j <= 14; j++) { const t = j / 14, q = [top[0] + Math.cos(a) * R * t * (1 - 0.12 * t), top[1] + R * (rise * 0.72 * t - 0.78 * t * t), top[2] + Math.sin(a) * R * t * (1 - 0.12 * t)]; if (j && !may(...q)) break; F.push([...q, T * 0.13 * (1.05 - t)]); } if (F.length < 3) continue; out.limbs.push(F);
    for (let j = 1; j < F.length; j++) for (const [m, s] of [[0, -1], [0, 1], [0.5, -1], [0.5, 1]]) { const t = j / 14, q = F[j - 1].map((x, c) => x + (F[j][c] - x) * (1 - m)), v = unit(sub(F[j], F[j - 1])), o = [-Math.sin(a) * s, -0.35 - 0.4 * t, Math.cos(a) * s]; leaf(out, q.slice(0, 3), add(o, v, 0.75), [0, 1, 0], R * 0.3 * Math.sin(Math.PI * clamp(0.16 + 0.8 * t, 0, 1)), 0.2 + 0.6 * g()); } }
}
function hedge(out, { r, h, d, g, H, may }) {      // clipped: leaves all over a box with soft corners, stems inside. r: half its length, d: half its depth
  const n = clamp(Math.round(r * 2), 2, 40); for (let i = 0; i < n; i++) { const x = -r + (2 * r * (i + 0.5)) / n; out.limbs.push([[x, 0, 0, 0.05], [x + 0.1 * (g() - 0.5), h * 0.45, 0.1 * (g() - 0.5), 0.035], [x + 0.3 * (g() - 0.5), h * 0.85, 0.3 * d * (g() - 0.5), 0.015]]); }
  const S = [[2 * r * h * 2, 'z'], [2 * d * h * 2, 'x'], [2 * r * 2 * d, 'y']], all = S.reduce((a, s) => a + s[0], 0), many = clamp(all * 60, 900, 7000), s0 = Math.sqrt(all / many) * 1.25;
  for (let i = 0; i < many; i++) { let k = g() * all, f = 0; while (k > S[f][0] && f < 2) k -= S[f++][0]; const s = g() < 0.5 ? -1 : 1, u = 2 * g() - 1, v = g(), dent = 1 - 0.05 * g(), p = f === 0 ? [u * r, v * h, s * d * dent] : f === 1 ? [s * r * dent, v * h, u * d] : [u * r, h * dent, (2 * v - 1) * d], o = f === 0 ? [0, 0, s] : f === 1 ? [s, 0, 0] : [0, 1, 0]; if (!may(...p)) continue; leaf(out, p, [g() - 0.5 + o[0] * 0.5, g() - 0.2 + o[1] * 0.4, g() - 0.5 + o[2] * 0.5], add(o, [0, 0.5, 0]), s0 * (0.8 + 0.5 * g()), g()); }
}
function grass(out, { r, h, g, may }) { for (let i = 0; i < 260; i++) { const a = g() * TAU, q = r * 0.16 * Math.sqrt(g()), o = 0.15 + 0.85 * g(), p = [q * Math.cos(a), 0, q * Math.sin(a)]; if (!may(...p)) continue; leaf(out, p, [Math.cos(a) * o * r / h, 1, Math.sin(a) * o * r / h], [-Math.cos(a), 0.4, -Math.sin(a)], h * (0.7 + 0.35 * g()) * Math.hypot(1, 0.35 * o * r / h), g()); } }
function agave(out, { r, h, g }) { for (let i = 0; i < 34; i++) { const t = i / 34, a = i * 2.39996, up = 0.18 + 1.5 * t, l = Math.min(r * (1.02 - 0.2 * t), 9) * Math.hypot(1, 0.3); leaf(out, [Math.cos(a) * r * 0.05, h * 0.05 + t * h * 0.08, Math.sin(a) * r * 0.05], [Math.cos(a), up * Math.min(1, h / r), Math.sin(a)], [-Math.cos(a) * 0.4, 1, -Math.sin(a) * 0.4], l * (0.92 + 0.12 * g()), g()); } }
export { clamp, add, sub, len, unit, dice, egg };
