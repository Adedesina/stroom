// The solid parts of a lift that has a drive (lifts.js), one list for 3D, the section and the IFC file (2026-12-24).
// Every part is a closed piece { v, t, part }: v in plan cells and inches above the floor the lift starts on. What is drawn is what is
// really there: the car with its open front and doors, the doors at each floor, guide rails, counterweight and ropes or jacks, the machine, the pit,
// and the head of the shaft and the machine room where they stand above the roof. Nothing stands in for something else.
import { RULES } from './rules.js';
import { solidOf, BOX_T } from './stairs.js';

const CELL = 6;
// top: draw nothing above this height (inches), when the drawing stops at a floor; null = all of it
export function liftMesh(pl, { top = null } = {}) {
  if (!pl.drive) return []; const out = [], D = RULES.liftDrawn, { lo, hi, deep, front, rear, cw, mid, s } = pl.at, u = pl.u, v = pl.v, o = [pl.outline[0][0] - (v[0] * lo) / CELL, pl.outline[0][1] - (v[1] * lo) / CELL];
  const P = (a, b, z) => [o[0] + (u[0] * a + v[0] * b) / CELL, o[1] + (u[1] * a + v[1] * b) / CELL, z], cap = top ?? Infinity;
  const box = (a0, a1, b0, b1, z0, z1, part) => { z1 = Math.min(z1, cap); if (a1 - a0 < 1e-6 || b1 - b0 < 1e-6 || z1 - z0 < 1e-6) return; const r = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]; out.push(solidOf({ v: [...r.map(([a, b]) => P(a, b, z0)), ...r.map(([a, b]) => P(a, b, z1))], t: BOX_T, part })); };
  // a round bar: upright, or lying along b
  const bar = (f, n, part) => { const w = [0, 1].flatMap((k) => Array.from({ length: n }, (_, i) => f(k, (i / n) * 2 * Math.PI))), t = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push([i, j, j + n], [i, j + n, i + n]); if (i > 1) t.push([0, i, i - 1], [n, n + i - 1, n + i]); } out.push(solidOf({ v: w, t, part })); };
  const post = (a, b, r, z0, z1, part) => { z1 = Math.min(z1, cap); if (z1 > z0) bar((k, g) => P(a + r * Math.cos(g), b + r * Math.sin(g), k ? z1 : z0), 16, part); };
  // four walls round a space, with a way in through one of them if asked: door = [b0, b1, height] in the wall at its front
  const walls = (a0, a1, b0, b1, z0, z1, part, door = null) => {
    const w = D.wall; box(a1, a1 + w, b0 - w, b1 + w, z0, z1, part); box(a0, a1, b0 - w, b0, z0, z1, part); box(a0, a1, b1, b1 + w, z0, z1, part);
    if (!door) return box(a0 - w, a0, b0 - w, b1 + w, z0, z1, part);
    box(a0 - w, a0, b0 - w, door[0], z0, z1, part); box(a0 - w, a0, door[1], b1 + w, z0, z1, part); box(a0 - w, a0, door[0], door[1], z0 + door[2], z1, part);
  };
  const rise = pl.rise || 0, H = RULES.liftCarHeight.value, dh = RULES.doorTall.value, hd = pl.door / 2, sh = D.shell, under = pl.slab ?? RULES.slabDepth.value, ceil = rise + pl.over, w = D.wall;
  // the pit: its floor, and its walls up to the slab
  box(-w, deep + w, lo - w, hi + w, -pl.pit - D.slab, -pl.pit, 'pit'); walls(0, deep, lo, hi, -pl.pit, -under, 'pit');
  // the car, at its lowest floor: platform, sides, back, front beside and over its door, roof, two door leaves
  const f0 = front - sh; box(f0, rear + sh, -cw - sh, cw + sh, -6, 0, 'car'); box(f0, rear + sh, -cw - sh, -cw, 0, H, 'car'); box(f0, rear + sh, cw, cw + sh, 0, H, 'car'); box(rear, rear + sh, -cw, cw, 0, H, 'car');
  if (hd < cw) { box(f0, front, -cw, -hd, 0, H, 'car'); box(f0, front, hd, cw, 0, H, 'car'); } box(f0, front, -Math.min(hd, cw), Math.min(hd, cw), dh, H, 'car'); box(f0, rear + sh, -cw - sh, cw + sh, H, H + 4, 'car');
  for (const k of [-1, 1]) box(f0 - 1.5, f0 - 0.25, Math.min(0, k * hd), Math.max(0, k * hd), 0, dh, 'door');
  // the doors at each floor it opens at, just inside the shaft's front
  for (const z of pl.stopsAt || [0]) for (const k of [-1, 1]) box(0.5, 1.75, Math.min(0, k * hd), Math.max(0, k * hd), z, z + dh, 'door');
  // guide rails, from the pit floor to just under the ceiling
  const railTop = pl.drive === 'hydraulic' ? rise + H + 24 : ceil - 10; for (const k of [-1, 1]) { const e = cw + sh + 0.25; box(mid - D.railD / 2, mid + D.railD / 2, k > 0 ? e : -e - D.railW, k > 0 ? e + D.railW : -e, -pl.pit, railTop, 'steel'); }
  if (pl.weight) {      // the counterweight is up when the car is down; belts or ropes run from both over the machine
    const side = pl.drive === 'mrl', c = side ? s * (cw + sh + 5 + D.weight / 2) : 0, half = side ? Math.min((rear - front) / 2, 24) : Math.min(cw, 30), a = side ? mid : rear + sh + 5 + D.weight / 2, t = D.weight / 2, wz = Math.min(rise, ceil - D.weightH - 40);
    if (side) box(mid - half, mid + half, c - t, c + t, wz, wz + D.weightH, 'weight'); else box(a - t, a + t, -half, half, wz, wz + D.weightH, 'weight');
    const z = side ? ceil - 22 : ceil + 24, r = 10; if (z + r <= cap) {
      if (side) { bar((k, g) => P(mid + (k ? 14 : -14), c + 7 * Math.cos(g), z + 7 * Math.sin(g)), 20, 'machine'); box(mid - 2, mid + 2, c - 0.5, c + 0.5, wz + D.weightH, z - 7, 'steel'); box(mid - 2, mid + 2, s * (cw + sh - 1) - 0.5, s * (cw + sh - 1) + 0.5, H + 4, z - 7, 'steel'); }
      else { const m = (front + (rear - front) / 2 + a) / 2, rr = (a - mid) / 2; bar((k, g) => P(m + rr * Math.cos(g), k ? 3 : -3, z + rr - 10 + rr * Math.sin(g)), 28, 'machine'); box(m - 12, m + 12, 3, 40, ceil, z + rr, 'machine'); box(mid - 0.5, mid + 0.5, -2, 2, H + 4, z + rr - 10, 'steel'); box(a - 0.5, a + 0.5, -2, 2, wz + D.weightH, z + rr - 10, 'steel'); }
    }
  }
  if (pl.jacks) {      // two jacks standing in the pit, and the beam they lift the car by
    const a = mid + D.railD / 2 + D.jack / 2 + 1, b = cw + sh + D.jack / 2 + 0.5; for (const k of [-1, 1]) { post(a, k * b, D.jack / 2, -pl.pit, H - 12, 'steel'); post(a, k * b, D.jack / 2 - 1, H - 12, H + 4, 'steel'); } box(a - 3, a + 3, -b - 3, b + 3, H + 4, H + 12, 'steel');
  }
  // above the roof: the head of the shaft, and over a traction lift its machine room with a door
  if (top == null && pl.ends && pl.over > pl.storey) {
    const z0 = rise + pl.storey; walls(0, deep, lo, hi, z0, ceil - (pl.room?.above ? 8 : 0), 'head'); if (!pl.room?.above) box(-w, deep + w, lo - w, hi + w, ceil, ceil + 8, 'head');
  }
  if (top == null && pl.ends && pl.room?.above && pl.over >= pl.storey) {
    const [a0, a1, b0, b1] = pl.room.at, m = (b0 + b1) / 2, z1 = ceil + pl.room.h, m0 = Math.max(a0, 0), m1 = Math.min(a1, deep);
    // its floor has the shaft's ropes going through it: four strips round a slot over the car and the weight
    const x0 = Math.max(m0, mid - 6), x1 = Math.min(m1, deep - 2); box(a0 - w, x0, b0 - w, b1 + w, ceil - 8, ceil, 'room'); box(x1, a1 + w, b0 - w, b1 + w, ceil - 8, ceil, 'room'); box(x0, x1, b0 - w, -6, ceil - 8, ceil, 'room'); box(x0, x1, 6, b1 + w, ceil - 8, ceil, 'room');
    walls(a0, a1, b0, b1, ceil, z1, 'room', [m + 40, m + 76, dh]); box(a0 - w, a1 + w, b0 - w, b1 + w, z1, z1 + 8, 'room');
  }
  return out;
}
