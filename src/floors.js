// floors.js: what the floor of a room is laid with, drawn in plan (2026-12-26, after the owner's two reference plans).
// It is said about a room (setRoom, `floor`, and `turn` for a quarter turn), so it is a step like any other and stays with the room when its walls move.
// Nothing is laid until somebody says so. "Every room" is one tap that proposes the usual finish by the use of each room and leaves alone what was chosen.
// Sizes are typical ones, recalled, to verify: they are a drawing's texture and no quantity is taken from them.
export const FLOORS = {
  boards: { t: 'Timber boards', w: 6, l: 84, color: '#b08a63' },
  herring: { t: 'Herringbone', w: 5, r: 5, color: '#b08a63' },
  tile: { t: 'Small tiles', w: 6, color: '#dcdad4' },
  large: { t: 'Large tiles', w: 24, color: '#d5d2ca' },
  carpet: { t: 'Carpet', color: '#cfc8bb' },
};
export const okFloor = (k) => (Object.hasOwn(FLOORS, k) ? k : null);
/** The usual floor for a room, from what it is used for; null where a bare floor is usual. */
export const usualFloor = (rm) => (rm.open ? null : /bath|shower|wc|toilet|locker/i.test(rm.tag) ? 'tile' : rm.out || /kitchen|laundry|utility|entry|entrance|lobby|terrace|porch|patio|balcony/i.test(rm.tag) ? 'large' : /garage|storage|mechanical|plant|parking|shaft|lift|workshop/i.test(`${rm.tag} ${rm.given || ''}`) ? null : 'boards');
/** The steps that give every room of a floor its usual finish. rid: makes an id. Rooms that have one keep it. */
export const everyFloor = (rooms, rid) => rooms.flatMap((r) => { const k = r.said?.floor ? null : usualFloor(r); return k ? [{ t: 'setRoom', id: r.said?.id || rid('rm'), x: r.said?.x ?? r.label.x, y: r.said?.y ?? r.label.y, set: { floor: k } }] : []; });

const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
/**
 * Draws it. The caller has clipped to the room. box: the room in pixels [x0, y0, x1, y1]; k: pixels to an inch; view: [w, h] of the picture; ink: a colour.
 * Lines closer than three pixels turn to grey mud, so a floor seen from far off shows every second or fourth of them.
 */
export function layFloor(g, kind, box, k, view, ink, turn = false) {
  const F = FLOORS[kind]; if (!F) return; let [x0, y0, x1, y1] = box; const [vx0, vy0, vx1, vy1] = [Math.max(x0, 0), Math.max(y0, 0), Math.min(x1, view[0]), Math.min(y1, view[1])]; if (vx1 <= vx0 || vy1 <= vy0) return;
  g.save(); g.strokeStyle = g.fillStyle = ink; g.lineWidth = 0.6; g.setLineDash([]); const far = (w) => { let n = 1; while (w * k * n < 3.2) n *= 2; return n; };
  if (kind === 'boards') {
    const along = (x1 - x0 >= y1 - y0) !== turn, n = far(F.w), st = F.w * k * n, [a0, a1, b0, b1, c0, c1] = along ? [y0, y1, vx0, vx1, vy0, vy1] : [x0, x1, vy0, vy1, vx0, vx1], from = along ? x0 : y0, L = F.l * k;      // a: across the boards, b: along them
    g.globalAlpha = 0.2; g.beginPath(); for (let i = Math.max(0, Math.floor((c0 - a0) / st)); a0 + i * st <= Math.min(a1, c1); i++) { const a = a0 + i * st; if (along) { g.moveTo(b0, a); g.lineTo(b1, a); } else { g.moveTo(a, b0); g.lineTo(a, b1); }
      if (st < 3.5) continue; for (let q = Math.floor((b0 - from) / L) - 1; from + q * L < b1; q++) { const b = from + (q + hash(i * n) * 0.92) * L; if (b < b0 || b > b1) continue; if (along) { g.moveTo(b, a); g.lineTo(b, a + st); } else { g.moveTo(a, b); g.lineTo(a + st, b); } } }
    g.stroke();
  } else if (kind === 'tile' || kind === 'large') {
    const st = F.w * k * far(F.w); g.globalAlpha = kind === 'tile' ? 0.2 : 0.24; g.beginPath(); for (let i = Math.floor((vx0 - x0) / st); x0 + i * st <= vx1; i++) { g.moveTo(x0 + i * st, vy0); g.lineTo(x0 + i * st, vy1); } for (let i = Math.floor((vy0 - y0) / st); y0 + i * st <= vy1; i++) { g.moveTo(vx0, y0 + i * st); g.lineTo(vx1, y0 + i * st); } g.stroke();
  } else if (kind === 'herring') {
    // blocks r times as long as wide, a square grid seen on the slant: on row j a block lies from column j + 2rm, in column i one stands from row i - 2r + 1
    const n = far(F.w), w = F.w * k * n, r = F.r, m = 2 * r, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, c = Math.SQRT1_2, U = (x, y) => [((x - cx) * c + (y - cy) * c) / w, (-(x - cx) * c + (y - cy) * c) / w], Q = [[vx0, vy0], [vx1, vy0], [vx1, vy1], [vx0, vy1]].map((p) => U(...p)), lo = [0, 1].map((i) => Math.floor(Math.min(...Q.map((q) => q[i]))) - 1), hi = [0, 1].map((i) => Math.ceil(Math.max(...Q.map((q) => q[i]))) + 1);
    const P = (i, j) => [cx + (i * c - j * c) * w, cy + (i * c + j * c) * w], ln = (a, b, d, e) => { g.moveTo(...P(a, b)); g.lineTo(...P(d, e)); };
    g.globalAlpha = 0.2; g.beginPath();
    for (let j = lo[1]; j <= hi[1]; j++) for (let i = j + m * Math.floor((lo[0] - j - r) / m); i <= hi[0]; i += m) { ln(i, j, i + r, j); ln(i, j, i, j + 1); }
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = i - m + 1 + m * Math.floor((lo[1] - i + m - 1 - r) / m); j <= hi[1]; j += m) { ln(i, j, i + 1, j); ln(i, j, i, j + r); }
    g.stroke();
  } else {
    const st = 3.6 * k * far(3.6), q = Math.max(0.7, Math.min(1.2, 0.3 * k)); g.globalAlpha = 0.28; g.beginPath(); for (let i = Math.floor((vx0 - x0) / st); x0 + i * st < vx1; i++) for (let j = Math.floor((vy0 - y0) / st); y0 + j * st < vy1; j++) { const h = hash(i * 57 + j * 131); g.rect(x0 + (i + h) * st, y0 + (j + hash(h * 977)) * st, q, q); } g.fill();
  }
  g.restore();
}
