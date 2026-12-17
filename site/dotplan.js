// The landing page plan, drawn in dots (mockup A, kept for the front page by the owner, 2026-12-17).
// The editor draws walls as walls; this is the poster version of the same bedroom story.
const W = 64, H = 48;
const solid = new Set(); const k = (x, y) => y * 1000 + x;
const wall = (x0, y0, x1, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) solid.add(k(x, y)); };
wall(0, 0, W - 1, 0); wall(0, H - 1, W - 1, H - 1); wall(0, 0, 0, H - 1); wall(W - 1, 0, W - 1, H - 1);
wall(36, 0, 36, H - 1); wall(37, 30, W - 1, 30);
const gaps = [[36, 22, 36, 27], [44, 30, 49, 30], [14, H - 1, 19, H - 1]]; // doors
const glass = [[W - 1, 9, W - 1, 21], [0, 12, 0, 22], [8, 0, 22, 0]];     // windows (east window = the story)
const inR = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
const WALLS = [], FLOOR = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (solid.has(k(x, y)) && !gaps.some(g => inR(g, x, y))) WALLS.push({ x, y, g: glass.some(g => inR(g, x, y)) });
  else if (!solid.has(k(x, y))) FLOOR.push({ x, y });
}
// order walls along the perimeter-ish so they "draw" in
WALLS.forEach(p => { p.o = (Math.atan2(p.y - H / 2, p.x - W / 2) + Math.PI) / (2 * Math.PI) + (p.x === 36 || p.y === 30 && p.x > 36 ? 1 : 0); });
WALLS.sort((a, b) => a.o - b.o);

const BED_A = { x0: 37, y0: 9, x1: 50, y1: 20, face: [40, 14.5], gaze: 1 };  // headboard on the inside wall, facing the window
const BED_B = { x0: 49, y0: 9, x1: 62, y1: 20, face: [59, 14.5], gaze: -1 }; // headboard on the window wall
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

export function planStory(canvas, { onStep, loop = 15, still = null } = {}) {
  const ctx = canvas.getContext('2d');
  let dpr = 1, cw = 0, ch = 0, s = 1, ox = 0, oy = 0;
  const fit = () => {
    dpr = Math.min(devicePixelRatio || 1, 2); const b = canvas.getBoundingClientRect();
    cw = b.width; ch = b.height; canvas.width = cw * dpr; canvas.height = ch * dpr;
    s = Math.min(cw / (W + 6), ch / (H + 6)); ox = (cw - W * s) / 2; oy = (ch - H * s) / 2;
  };
  fit(); addEventListener('resize', fit);
  const css = getComputedStyle(document.documentElement);
  const C = n => css.getPropertyValue(n).trim();
  const ink = C('--ink'), faint = C('--faint'), sun = C('--sun'), red = C('--red'), green = C('--green');
  const dot = (x, y, r, c, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(ox + (x + .5) * s, oy + (y + .5) * s, r * s, 0, 7); ctx.fill(); };
  let lastStep = -1;

  function frame(now) {
    const t = still ?? (now / 1000) % loop;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    // 1 grid + floor (always faint)
    const fl = ease(t / 1.2);
    for (const p of FLOOR) if ((p.x + p.y) % 2 === 0) dot(p.x, p.y, .09, faint, fl);
    // 2 walls draw in 0.3 -> 3 s
    const wn = Math.floor(WALLS.length * ease((t - .3) / 2.7));
    for (let i = 0; i < wn; i++) { const p = WALLS[i]; dot(p.x, p.y, p.g ? .2 : .36, p.g ? '#7f807a' : ink); }
    // 3 bed: A from 3.3, swaps to B at 10.2
    const turned = t > 10.2;
    const bed = turned ? BED_B : BED_A;
    const ba = turned ? ease((t - 10.2) / .8) : ease((t - 3.3) / .7) * (t > 9.6 ? 1 - ease((t - 9.6) / .6) : 1);
    if (ba > 0) for (let x = bed.x0; x <= bed.x1; x++) for (let y = bed.y0; y <= bed.y1; y++) {
      const edge = x === bed.x0 || x === bed.x1 || y === bed.y0 || y === bed.y1;
      const head = bed.gaze > 0 ? x <= bed.x0 + 2 : x >= bed.x1 - 2;
      if (edge || head) dot(x, y, head ? .3 : .24, ink, ba * (head ? 1 : .85));
    }
    // 4 sun patch: morning sun through the east window, sweeping deeper 5 -> 9 s (and again after the turn)
    const sweep = t < 10.2 ? ease((t - 5) / 3.4) : ease((t - 11) / 2.4);
    const sa = (t < 10.2 ? ease((t - 4.8) / .6) * (1 - ease((t - 9.4) / .6)) : ease((t - 10.8) / .6)) * (t > loop - .8 ? 1 - ease((t - loop + .8) / .7) : 1);
    let hit = false;
    if (sa > 0) {
      const depth = 4 + sweep * 26, slope = -.18;
      for (const p of FLOOR) {
        const d = W - 1 - p.x; if (d < 1 || d > depth) continue;
        const yc = p.y - d * slope; if (yc < 9 || yc > 21) continue;
        if (p.x <= 36) continue;
        const onBed = p.x >= bed.x0 && p.x <= bed.x1 && p.y >= bed.y0 && p.y <= bed.y1;
        const behind = turned && p.x > 59; // headboard shades the face
        if (behind) continue;
        dot(p.x, p.y, onBed ? .2 : .24, sun, sa * (.55 + .45 * (1 - d / 30)));
      }
      const [fx, fy] = bed.face, fd = W - 1 - fx, fyc = fy - fd * slope;
      hit = !turned && fd <= depth && fyc >= 9 && fyc <= 21;
    }
    // 5 the sleeper: face dot + gaze
    if (ba > .3) {
      const [fx, fy] = bed.face;
      const c = hit ? red : t > 11.5 ? green : ink;
      dot(fx, fy, .9, c, ba);
      ctx.globalAlpha = ba; ctx.strokeStyle = c; ctx.lineWidth = 1.2; ctx.beginPath();
      ctx.moveTo(ox + (fx + .5 + bed.gaze * 1.6) * s, oy + (fy + .5) * s); ctx.lineTo(ox + (fx + .5 + bed.gaze * 5) * s, oy + (fy + .5) * s); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const step = t < 3.3 ? 0 : t < 4.8 ? 1 : t < 9.6 ? (hit ? 3 : 2) : t < 11.5 ? 4 : 5;
    if (onStep && step !== lastStep) { lastStep = step; onStep(step, { hit, turned }); }
    if (still == null) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { toPx: (x, y) => [ox + (x + .5) * s, oy + (y + .5) * s] };
}
