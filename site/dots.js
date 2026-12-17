// Stroom front page: the plan story (drawn as architects draw: walls, glazing, door swings, a lot line) and dot-matrix type.
// The plan story loops: walls form -> bed drops in -> morning sun reaches the sleeper's eyes -> bed turns -> clear.
// The plan is the planner's test shell, not a real site; the sun patch is illustrative (the real sun lens lives in the planner).

const GLYPHS = { // 5x7 dot-matrix, rows top to bottom
  D:['11110','10001','10001','10001','10001','10001','11110'], R:['11110','10001','10001','11110','10100','10010','10001'],
  A:['01110','10001','10001','11111','10001','10001','10001'], W:['10001','10001','10001','10101','10101','10101','01010'],
  L:['10000','10000','10000','10000','10000','10000','11111'], I:['11111','00100','00100','00100','00100','00100','11111'],
  V:['10001','10001','10001','10001','10001','01010','00100'], E:['11111','10000','10000','11110','10000','10000','11111'],
  F:['11111','10000','10000','11110','10000','10000','10000'], O:['01110','10001','10001','10001','10001','10001','01110'],
  K:['10001','10010','10100','11000','10100','10010','10001'], U:['10001','10001','10001','10001','10001','10001','01110'],
  P:['11110','10001','10001','11110','10000','10000','10000'], T:['11111','00100','00100','00100','00100','00100','00100'],
  S:['01111','10000','10000','01110','00001','00001','11110'], C:['01110','10001','10000','10000','10000','10001','01110'],
  H:['10001','10001','10001','11111','10001','10001','10001'], G:['01110','10001','10000','10111','10001','10001','01111'],
  N:['10001','11001','10101','10011','10001','10001','10001'], M:['10001','11011','10101','10101','10001','10001','10001'],
  X:['10001','10001','01010','00100','01010','10001','10001'], Y:['10001','10001','01010','00100','00100','00100','00100'], B:['11110','10001','10001','11110','10001','10001','11110'],
  '0':['01110','10001','10011','10101','11001','10001','01110'], '1':['00100','01100','00100','00100','00100','00100','01110'],
  '2':['01110','10001','00001','00010','00100','01000','11111'], '3':['11110','00001','00001','01110','00001','00001','11110'],
  '4':['00010','00110','01010','10010','11111','00010','00010'], '5':['11111','10000','11110','00001','00001','10001','01110'],
  '6':['00110','01000','10000','11110','10001','10001','01110'], '7':['11111','00001','00010','00100','01000','01000','01000'],
  '8':['01110','10001','10001','01110','10001','10001','01110'], '9':['01110','10001','10001','01111','00001','00010','01100'], '.':['00000','00000','00000','00000','00000','00000','00100'], ' ':['000','000','000','000','000','000','000'],
};

export function dotWord(svg, text, { pitch = 9, r = 2.6 } = {}) {
  let x = 0, out = '';
  for (const ch of text) {
    const g = GLYPHS[ch]; if (!g) continue;
    g.forEach((row, j) => [...row].forEach((b, i) => { if (b === '1') out += `<circle cx="${(x + i) * pitch + r}" cy="${j * pitch + r}" r="${r}"/>`; }));
    x += g[0].length + 1.4;
  }
  svg.setAttribute('viewBox', `0 0 ${x * pitch} ${7 * pitch}`);
  svg.innerHTML = `<g fill="currentColor">${out}</g>`;
}

// ---- the plan, drawn as an architect would: solid walls, glazing lines, door swings, a lot line.
// Units are 6 in cells; the house is 64 x 48 (32 x 24 ft). The lot is not a rectangle (real parcels aren't).
const W = 64, H = 48;
const LOT = [[-9, -11], [79, -16], [74, 60], [-14, 55]];
const EXT = 1, INT = .7;
// wall runs: [x0, y0, x1, y1, thickness, openings along the run as [from, to, kind]]
const RUNS = [
  [0, 0, W, 0, EXT, [[8, 23, 'win']]],
  [W - EXT, 0, W - EXT, H, EXT, [[9, 22, 'win']]],
  [W, H - EXT, 0, H - EXT, EXT, [[44, 50, 'door', -1]]],
  [0, H, 0, 0, EXT, [[25, 36, 'win']]],
  [36, 0, 36, H, INT, [[22, 28, 'door', 1]]],
  [36.7, 30, W - EXT, 30, INT, [[7, 13, 'door', 1]]],
];
const BED_A = { x0: 37.4, y0: 9, x1: 50.5, y1: 19.5, face: [40.5, 14.25], gaze: 1 };
const BED_B = { x0: 49.5, y0: 9, x1: 62.6, y1: 19.5, face: [59.5, 14.25], gaze: -1 };
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const SLOPE = -.18; // the sun's plan direction: each cell inward shifts the patch .18 cells north

export function planStory(canvas, { onStep, loop = 15, still = null } = {}) {
  const ctx = canvas.getContext('2d');
  let dpr = 1, cw = 0, ch = 0, s = 1, ox = 0, oy = 0;
  const bx0 = -15, by0 = -17, bx1 = 80, by1 = 61;
  const fit = () => {
    dpr = Math.min(devicePixelRatio || 1, 2); const b = canvas.getBoundingClientRect();
    cw = b.width; ch = b.height; canvas.width = cw * dpr; canvas.height = ch * dpr;
    s = Math.min(cw / (bx1 - bx0), ch / (by1 - by0)); ox = (cw - (bx1 - bx0) * s) / 2 - bx0 * s; oy = (ch - (by1 - by0) * s) / 2 - by0 * s;
  };
  fit(); addEventListener('resize', fit);
  const css = getComputedStyle(document.documentElement);
  const C = n => css.getPropertyValue(n).trim();
  const ink = C('--ink'), faint = C('--faint'), sun = C('--sun'), red = C('--red'), green = C('--green'), bg = C('--bg');
  const X = x => ox + x * s, Y = y => oy + y * s;
  let lastStep = -1;

  function run(r, p) { // draw one wall run up to fraction p, leaving openings
    const [x0, y0, x1, y1, th, ops] = r, len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    const nx = -uy, ny = ux, horiz = Math.abs(ux) > .5;
    const pieces = []; let a = 0;
    for (const [f, t2] of ops) { pieces.push([a, f]); a = t2; } pieces.push([a, len]);
    const upto = len * p;
    ctx.fillStyle = ink;
    for (const [a0, a1] of pieces) {
      const e = Math.min(a1, upto); if (e <= a0) continue;
      const ax = x0 + ux * a0, ay = y0 + uy * a0, ex = x0 + ux * e, ey = y0 + uy * e;
      const qx = horiz ? 0 : th, qy = horiz ? th : 0;
      const minx = Math.min(ax, ex), miny = Math.min(ay, ey);
      ctx.fillRect(X(minx), Y(miny), Math.abs(ex - ax) * s + qx * s, Math.abs(ey - ay) * s + qy * s);
    }
    ctx.strokeStyle = ink; ctx.lineWidth = 1;
    for (const [f, t2, kind] of ops) {
      if (upto < t2) continue;
      const ax = x0 + ux * f, ay = y0 + uy * f, ex = x0 + ux * t2, ey = y0 + uy * t2;
      if (kind === 'win') { // two glass lines and the jamb returns
        for (const o of [th * .3, th * .7]) {
          const ox2 = horiz ? 0 : o, oy2 = horiz ? o : 0;
          ctx.beginPath(); ctx.moveTo(X(ax + ox2), Y(ay + oy2)); ctx.lineTo(X(ex + ox2), Y(ey + oy2)); ctx.stroke();
        }
      } else { // door: leaf + quarter swing toward `side` of the wall (+1 = past the drawn thickness)
        const side = r[5].find(o => o[0] === f)[3] || 1, w = Math.abs(t2 - f);
        const nX = horiz ? 0 : 1, nY = horiz ? 1 : 0;
        const hx = ax + (side > 0 ? nX * th : 0), hy = ay + (side > 0 ? nY * th : 0);
        const lx = hx + side * nX * w, ly = hy + side * nY * w;     // leaf, open 90 degrees
        const cx2 = hx + (ex - ax), cy2 = hy + (ey - ay);             // closed position
        ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X(hx), Y(hy)); ctx.lineTo(X(lx), Y(ly)); ctx.stroke();
        const a0 = Math.atan2(ly - hy, lx - hx), a1 = Math.atan2(cy2 - hy, cx2 - hx);
        let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        ctx.lineWidth = .7; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.arc(X(hx), Y(hy), w * s, a0, a1, d < 0); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }

  function frame(now) {
    const t = still ?? (now / 1000) % loop;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    const fl = ease(t / 1.2);
    // the 6 in grid, very faint, only inside the house
    ctx.globalAlpha = fl * .9; ctx.fillStyle = faint;
    for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) ctx.fillRect(X(x) - .6, Y(y) - .6, 1.2, 1.2);
    // lot line: dash-dot, irregular
    ctx.globalAlpha = fl; ctx.strokeStyle = '#8a8b86'; ctx.lineWidth = 1; ctx.setLineDash([14, 4, 2, 4]);
    ctx.beginPath(); LOT.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // sun patch first (under the furniture)
    const turned = t > 10.2, bed = turned ? BED_B : BED_A;
    const sweep = t < 10.2 ? ease((t - 5) / 3.4) : ease((t - 11) / 2.4);
    const sa = (t < 10.2 ? ease((t - 4.8) / .6) * (1 - ease((t - 9.4) / .6)) : ease((t - 10.8) / .6)) * (t > loop - .8 ? 1 - ease((t - loop + .8) / .7) : 1);
    let hit = false;
    if (sa > 0) {
      const L = 4 + sweep * 26, gx = W - EXT;
      ctx.save(); ctx.beginPath(); ctx.rect(X(36.7), Y(EXT), (gx - 36.7) * s, (30 - EXT) * s); ctx.clip();
      ctx.globalAlpha = sa * .55; ctx.fillStyle = sun; ctx.beginPath();
      ctx.moveTo(X(gx), Y(9)); ctx.lineTo(X(gx), Y(22)); ctx.lineTo(X(gx - L), Y(22 + SLOPE * L)); ctx.lineTo(X(gx - L), Y(9 + SLOPE * L)); ctx.closePath(); ctx.fill();
      ctx.restore(); ctx.globalAlpha = 1;
      const [fx, fy] = bed.face, fd = gx - fx, fyc = fy - fd * SLOPE;
      hit = !turned && fd <= L && fyc >= 9 && fyc <= 22;
    }
    // walls draw in 0.3 -> 3 s, one run after another
    const wp = ease((t - .3) / 2.7) * RUNS.length;
    RUNS.forEach((r, i) => { const p = Math.max(0, Math.min(1, wp - i)); if (p > 0) run(r, p); });
    // bed
    const ba = turned ? ease((t - 10.2) / .8) : ease((t - 3.3) / .7) * (t > 9.6 ? 1 - ease((t - 9.6) / .6) : 1);
    if (ba > 0) {
      ctx.globalAlpha = ba; ctx.strokeStyle = ink; ctx.lineWidth = 1.3;
      ctx.fillStyle = 'rgba(236,235,232,.55)';
      ctx.fillRect(X(bed.x0), Y(bed.y0), (bed.x1 - bed.x0) * s, (bed.y1 - bed.y0) * s);
      ctx.strokeRect(X(bed.x0), Y(bed.y0), (bed.x1 - bed.x0) * s, (bed.y1 - bed.y0) * s);
      const hx = bed.gaze > 0 ? bed.x0 + .5 : bed.x1 - 3, my = (bed.y0 + bed.y1) / 2;
      ctx.lineWidth = 1;
      ctx.strokeRect(X(hx), Y(bed.y0 + .8), 2.5 * s, (my - bed.y0 - 1.3) * s);
      ctx.strokeRect(X(hx), Y(my + .5), 2.5 * s, (bed.y1 - my - 1.3) * s);
      const fold = bed.gaze > 0 ? bed.x0 + 5 : bed.x1 - 5;
      ctx.beginPath(); ctx.moveTo(X(fold), Y(bed.y0)); ctx.lineTo(X(fold), Y(bed.y1)); ctx.stroke();
    }
    // the sleeper: face + gaze
    if (ba > .3) {
      const [fx, fy] = bed.face;
      const c = hit ? red : t > 11.5 ? green : ink;
      ctx.globalAlpha = ba; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(fx), Y(fy), .85 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = 1.4; ctx.beginPath();
      ctx.moveTo(X(fx + bed.gaze * 1.6), Y(fy)); ctx.lineTo(X(fx + bed.gaze * 5.5), Y(fy)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(fx + bed.gaze * 6.5), Y(fy)); ctx.lineTo(X(fx + bed.gaze * 5), Y(fy - .9)); ctx.lineTo(X(fx + bed.gaze * 5), Y(fy + .9)); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const step = t < 3.3 ? 0 : t < 4.8 ? 1 : t < 9.6 ? (hit ? 3 : 2) : t < 11.5 ? 4 : 5;
    if (onStep && step !== lastStep) { lastStep = step; onStep(step, { hit, turned }); }
    if (still == null) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { toPx: (x, y) => [X(x), Y(y)] };
}
