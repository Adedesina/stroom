// axon.js: the level standing up, as a planometric: the plan turned 30 degrees, true to scale, with the walls cut at 4 ft.
import { centerline, wallOutline, wallT } from '../../src/walls.js';
const T = Math.PI / 6, C = Math.cos(T), S = Math.sin(T);
export function drawAxon(g, W, H, state, v, look) {
  const walls = Object.values(state.walls), xs = walls.flatMap((w) => [w.x1, w.x2]), ys = walls.flatMap((w) => [w.y1, w.y2]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, k = v.scale * 0.82, ox = v.ox + cx * v.scale, oy = v.oy + cy * v.scale;
  const at = ([x, y], z = 0) => { const a = x - cx, b = y - cy; return [ox + (a * C - b * S) * k, oy + (a * S + b * C) * k - (z / 6) * k]; }, depth = (p) => (p[0] - cx) * S + (p[1] - cy) * C;
  g.clearRect(0, 0, W, H); g.lineJoin = 'round'; const F = [];
  const floor = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)], [Math.min(...xs), Math.max(...ys)]]; void floor;
  for (const w of walls) {
    const h = w.kind === 'guard' ? 42 : w.kind === 'curtain' || w.kind === 'glass' ? 96 : 48, glass = w.kind === 'curtain' || w.kind === 'glass' || w.kind === 'guard';
    for (const r0 of wallOutline(centerline(w), Math.max(wallT(w), 0.35))) { let a = 0; r0.forEach((p, i) => { const q = r0[(i + 1) % r0.length]; a += p[0] * q[1] - q[0] * p[1]; }); const r = a < 0 ? [...r0].reverse() : r0;
      r.forEach((p, i) => { const q = r[(i + 1) % r.length], nx = q[1] - p[1], ny = -(q[0] - p[0]); if (nx * S + ny * C <= 0 || Math.hypot(nx, ny) < 0.02) return; const l = Math.hypot(nx, ny), lit = (nx * C - ny * S) / l; F.push({ d: depth([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]), P: [at(p), at(q), at(q, h), at(p, h)], f: glass ? null : lit > 0 ? '#e2dfd8' : '#cbc7be', glass, long: l > 2 }); });
      F.push({ d: Math.max(...r.map(depth)) - 0.01, P: r.map((p) => at(p, h)), f: glass ? '#f6f5f2' : '#111211', top: true, glass }); }
  }
  F.sort((a, b) => a.d - b.d);
  for (const f of F) { g.beginPath(); f.P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); if (f.glass && !f.top) { g.fillStyle = 'rgba(200,212,218,.28)'; g.fill(); } else { g.fillStyle = f.f; g.fill(); } g.strokeStyle = look.ink; g.lineWidth = f.top ? 0.8 : 0.5; g.globalAlpha = f.top ? 0.9 : 0.55; if (f.top || f.long) g.stroke(); g.globalAlpha = 1; }
}
