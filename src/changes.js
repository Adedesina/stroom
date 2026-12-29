// changes.js: what is different between a plan as it was and as it is, one numbered change at a time: where on the plan, in words, and as one picture of
// before and after that can be sent to whoever draws the rest. compare.js says what each kind of thing is called and what can change on it.
import { partsOf } from './compare.js';
import { centerline, pathLength, wallT, CELL_IN } from './walls.js';
import { fmtIn } from './units.js';
import { kindOf } from './rules.js';

export const INK = { new: '#1d7f4c', gone: '#c8402f', moved: '#1f5fbf', other: '#1f5fbf' };
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02, cap = (s) => s[0].toUpperCase() + s.slice(1);
// how far on the plan, as it lies on the screen
export function wayOf(dx, dy) {
  const f = (v, a, b) => (Math.abs(v) * CELL_IN < 0.2 ? '' : `${fmtIn(Math.abs(v) * CELL_IN)} ${v > 0 ? a : b}`); return [f(dx, 'right', 'left'), f(dy, 'down', 'up')].filter(Boolean).join(' and ');
}
const middle = (P) => { const x = P.map((p) => p[0]), y = P.map((p) => p[1]); return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; };
const roomAt = (A, [x, y]) => { const W = A.W, i = Math.floor(x) - (A.ox || 0), j = Math.floor(y) - (A.oy || 0), r = i < 0 || j < 0 || i >= W || j >= A.H ? -1 : A.roomOf[j * W + i]; return r >= 0 && !A.rooms[r]?.out ? A.rooms[r].name : ''; };
// the rooms a wall stands between
function between(A, w) { const L = centerline(w), a = L[0], b = L[L.length - 1], m = L.length > 2 ? L[L.length >> 1] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d], R = [...new Set([1.5, -1.5].map((k) => roomAt(A, [m[0] + n[0] * k, m[1] + n[1] * k])).filter(Boolean))]; return R.length > 1 ? `between ${R[0]} and ${R[1]}` : R.length ? `of ${R[0]}` : ''; }

// was, is: { s: the state, A: its analysis }. outline(id, A, s): what a thing covers on the plan. here: `is` is one version and `was` another, and the words say so
export function changesOf(was, is, outline, here = false) {
  const at_ = here ? ' in this version' : '';
  const L = [], all = partsOf(was.s, is.s), walls = all.filter((q) => q.k === 'walls' && q.p && q.q), ends = (w) => [[w.x1, w.y1], [w.x2, w.y2]];
  const shift = (q) => { const a = ends(q.p), b = ends(q.q), d = a.map((p, i) => [b[i][0] - p[0], b[i][1] - p[1]]); return near(d[0], d[1]) && !near(d[0], [0, 0]) ? d[0] : null; }, went = walls.filter(shift);
  // a wall that only got longer or shorter because the wall it meets was moved goes with that one
  const follows = (q) => { if (shift(q) || q.words.some((w) => !/^moved/.test(w))) return false; const a = ends(q.p), b = ends(q.q); return went.some((m) => [0, 1].some((i) => !near(a[i], b[i]) && onLine(a[i], m.p) && onLine(b[i], m.q))); };
  for (const q of all) {
    if (q.k === 'rows') continue; const { p, q: now, k, id } = q, body = (x, o) => x && (k === 'walls' ? bandOf(x) : outline(id, o.A, o.s)), from = body(p, was), to = body(now, is), how = !p ? 'new' : !now ? 'gone' : 'other', at = middle((to || from)?.length ? to || from : [[0, 0]]);
    if (!(from?.length || to?.length)) continue; if (k === 'walls' && how === 'other' && follows(q)) continue;
    const A = how === 'gone' ? was.A : is.A, w = k === 'walls' ? now || p : null, place = w ? between(A, w) : ((r) => r && `in ${r}`)(roomAt(A, at)), name = k === 'furn' ? pieceName(A, id) || cap(q.name) : cap(q.name), it = { k, id, how, at, from, to, name, place, words: [] };
    if (how === 'other') {
      const d = k === 'walls' ? shift(q) : k === 'furn' || k === 'shapes' ? moved(from, to) : null;
      if (d) { it.how = 'moved'; it.words.push(`moved ${wayOf(d[0], d[1])}`); }
      else if (k === 'walls') { const a = pathLength(centerline(p)) * CELL_IN, b = pathLength(centerline(now)) * CELL_IN; if (fmtIn(a) !== fmtIn(b)) it.words.push(`${fmtIn(a)} to ${fmtIn(b)} long`); }
      else if ((k === 'doors' || k === 'wins') && p.wall === now.wall && Math.abs(p.s - now.s) > 0.01 && q.words.includes('moved')) { it.how = 'moved'; const a = middle(from), b = middle(to); it.words.push(`moved ${wayOf(b[0] - a[0], b[1] - a[1]) || 'along its wall'}`); }
      if (k === 'furn' && (p.rot || 0) !== (now.rot || 0)) it.words.push(`turned ${(((now.rot || 0) - (p.rot || 0)) % 360 + 360) % 360}°`);
      if (k === 'furn') { const a = sizeOf(was.A, id), b = sizeOf(is.A, id); if (a !== b) it.words.push(`${a} to ${b}`); }
      it.words.push(...q.words.filter((t) => !/^moved|^turned/.test(t) && !(k === 'furn' && /another size/.test(t) && it.words.length)));
      if (!it.words.length) it.words.push(...(q.words.length ? q.words : ['changed']));
    } else if (w) it.words.push(`${fmtIn(pathLength(centerline(w)) * CELL_IN)} long`); else if (k === 'furn') { const z = sizeOf(A, id); if (z) it.words.push(z); } else if (k === 'doors' || k === 'wins') it.words.push(`${fmtIn((now || p).width * CELL_IN)} wide`);
    L.push(it);
  }
  // what is gone first, then what is new, what moved, the rest; in each from the top of the plan down
  const order = { gone: 0, new: 1, moved: 2, other: 3 }; L.sort((a, b) => order[a.how] - order[b.how] || a.at[1] - b.at[1] || a.at[0] - b.at[0]); L.forEach((it, i) => { it.n = i + 1; it.say = `${{ new: `New${at_}: `, gone: `Gone${at_}: `, moved: '', other: '' }[it.how]}${it.how === 'new' || it.how === 'gone' ? it.name.toLowerCase() : it.name}${it.place ? ` ${it.place}` : ''}${it.words.length ? `${it.how === 'moved' || it.how === 'other' ? ':' : ','} ${it.words.join(', ')}` : ''}`; });
  return L;
}
// a wall as the strip it covers, straight or bent
const bandOf = (w) => { const L = centerline(w), t = wallT(w) / 2, side = (k) => L.map((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / d) * t * k, p[1] + ((b[0] - a[0]) / d) * t * k]; }); return [...side(1), ...side(-1).reverse()]; };
const onLine = (p, w) => { const d = [w.x2 - w.x1, w.y2 - w.y1], l = Math.hypot(...d) || 1, t = ((p[0] - w.x1) * d[0] + (p[1] - w.y1) * d[1]) / l; return Math.abs((p[0] - w.x1) * d[1] - (p[1] - w.y1) * d[0]) / l < 0.6 && t > -0.6 && t < l + 0.6; };
const moved = (a, b) => { if (!a?.length || !b?.length) return null; const p = middle(a), q = middle(b); return Math.hypot(q[0] - p[0], q[1] - p[1]) * CELL_IN < 0.2 ? null : [q[0] - p[0], q[1] - p[1]]; };
const pieceName = (A, id) => A.furn.find((x) => x.f.id === id)?.def.name?.split(',')[0];
const sizeOf = (A, id) => { const p = A.furn.find((x) => x.f.id === id); return p ? `${fmtIn(p.win)} by ${fmtIn(p.din)}` : ''; };
// the rooms that are new, gone or of another size, and what does not work now and did before
export function roomsOf(A, B) {
  const a = new Map(A.rooms.filter((r) => !r.out).map((r) => [r.name, r])), b = new Map(B.rooms.filter((r) => !r.out).map((r) => [r.name, r])), out = [], sf = (r) => Math.round(r.area).toLocaleString('en-US');
  for (const [n, r] of b) { const o = a.get(n); if (!o) out.push(`New room: ${n}, ${sf(r)} sq ft`); else if (Math.abs(o.area - r.area) >= 1) out.push(`${n}: ${sf(o)} to ${sf(r)} sq ft`); } for (const [n] of a) if (!b.has(n)) out.push(`No longer a room: ${n}`);
  const had = new Set(A.checks.map((c) => c.key)); for (const c of B.checks) if (!c.made && kindOf(c) === 'geometry' && !had.has(c.key)) out.push(`To look at: ${c.msg}`);
  return out;
}

// the marks: what is gone in red and dashed, what is new in green, what moved in blue with an arrow from where it stood. X, Y: from the plan to the paper
export function mark(g, L, X, Y, { now = true, size = 10, line = 2, face = 'sans-serif' } = {}) {
  const ring = (P, c, dash, fill) => { if (!P?.length) return; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.closePath(); if (fill) { g.globalAlpha = fill; g.fillStyle = c; g.fill(); g.globalAlpha = 1; } g.setLineDash(dash); g.strokeStyle = c; g.lineWidth = line; g.stroke(); g.setLineDash([]); };
  g.save(); g.lineJoin = 'round'; const seats = [];
  for (const it of L) {
    const c = INK[it.how], dash = [line * 3, line * 2]; if (now ? it.how === 'gone' : it.how === 'new') { if (now) ring(it.from, c, dash, 0.1); continue; }
    if (!now) { ring(it.from, c, it.how === 'gone' ? dash : [], 0.12); continue; }
    if (it.how === 'moved') { ring(it.from, c, dash, 0); const a = middle(it.from), b = middle(it.to), p = [X(a[0]), Y(a[1])], q = [X(b[0]), Y(b[1])], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > size * 1.5) { const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], h = size * 0.8; g.strokeStyle = g.fillStyle = c; g.lineWidth = line; g.beginPath(); g.moveTo(...p); g.lineTo(q[0] - u[0] * h, q[1] - u[1] * h); g.stroke(); g.beginPath(); g.moveTo(...q); g.lineTo(q[0] - u[0] * h - u[1] * h * 0.6, q[1] - u[1] * h + u[0] * h * 0.6); g.lineTo(q[0] - u[0] * h + u[1] * h * 0.6, q[1] - u[1] * h - u[0] * h * 0.6); g.fill(); } }
    ring(it.to, c, [], 0.16);
  }
  // the numbers last, over everything, each clear of the others
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const it of L) {
    if (now ? false : it.how === 'new') continue; const P = now ? it.to || it.from : it.from, m = middle(P), top = Math.min(...P.map((p) => p[1])); let q = [X(m[0]), Y(top) - size * 0.4]; for (let i = 0; i < 24 && seats.some((s) => Math.hypot(s[0] - q[0], s[1] - q[1]) < size * 2.1); i++) q = [X(m[0]) + Math.cos(i * 0.9) * size * (1.6 + i * 0.25), Y(top) + Math.sin(i * 0.9) * size * (1.6 + i * 0.25)]; seats.push(q);
    g.beginPath(); g.arc(q[0], q[1], size, 0, 7); g.fillStyle = INK[it.how]; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = line * 0.75; g.stroke(); g.fillStyle = '#ffffff'; g.font = `700 ${size * 1.2}px ${face}`; g.fillText(`${it.n}`, q[0], q[1] + size * 0.06);
  }
  g.restore();
}
// how a picture is laid out: the two plans side by side when they are upright, one over the other when they are wide
export function layout(B, wide = 1000) { const w = B[2] - B[0], h = B[3] - B[1], over = w > h * 1.35, W = over ? wide : (wide - 24) / 2, S = Math.min(W / w, 760 / h); return { over, W, H: Math.round(h * S), S }; }
// the lines of a text that fit a width
export function wrap(g, t, w) { const out = []; let l = ''; for (const q of `${t}`.split(' ')) { const n = l ? `${l} ${q}` : q; if (l && g.measureText(n).width > w) { out.push(l); l = q; } else l = n; } return l ? [...out, l] : out; }
// levels: [{ name, L, rooms, box, was, is }]; plan(canvas, view, one, size): draws one plan. One picture that says everything by itself: whoever gets it needs nothing else
export function picture({ title, when, levels, plan, face, names = ['BEFORE', 'AFTER'] }) {
  const W = 1000, M = 28, k = 2, tall = 40, cv = document.createElement('canvas'), g = cv.getContext('2d'), F = (w, s) => `${w} ${s}px ${face}`, blocks = levels.map((l) => { const y = layout(l.box, W - 2 * M); g.font = F(400, 16); const rows = [...l.L.map((it) => ({ it, t: wrap(g, it.say, W - 2 * M - 40) })), ...l.rooms.map((t) => ({ t: wrap(g, t, W - 2 * M - 40) }))], lh = rows.reduce((s, r) => s + r.t.length * 21 + 9, 0); return { l, y, rows, h: 34 + (y.over ? 2 * (y.H + 30) : y.H + 30) + 14 + lh + 20 }; });
  const H = Math.ceil(M + tall + blocks.reduce((s, b) => s + b.h, 0) + 26); cv.width = W * k; cv.height = H * k; g.scale(k, k); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.fillStyle = '#111211'; g.textBaseline = 'alphabetic'; g.font = F(700, 22); g.fillText(`What changed · ${title}`, M, M + 18); g.font = F(400, 13); g.fillStyle = '#6b6b68'; g.textAlign = 'right'; g.fillText(when, W - M, M + 17); g.textAlign = 'left';
  let y = M + tall;
  for (const b of blocks) {
    g.fillStyle = '#111211'; g.font = F(600, 16); g.fillText(b.l.name, M, y + 16); y += 34;
    for (const now of [false, true]) {
      const x = b.y.over || !now ? M : M + b.y.W + 24, top = b.y.over && now ? y + b.y.H + 30 : y, page = document.createElement('canvas'); Object.defineProperty(page, 'clientWidth', { value: b.y.W }); Object.defineProperty(page, 'clientHeight', { value: b.y.H });
      const v = { scale: b.y.S, ox: (b.y.W - (b.l.box[2] - b.l.box[0]) * b.y.S) / 2 - b.l.box[0] * b.y.S, oy: -b.l.box[1] * b.y.S }; plan(page, v, now ? b.l.is : b.l.was, k); g.drawImage(page, x, top + 20, b.y.W, b.y.H); g.save(); g.beginPath(); g.rect(x, top + 20, b.y.W, b.y.H); g.clip(); mark(g, b.l.L, (q) => x + v.ox + q * b.y.S, (q) => top + 20 + v.oy + q * b.y.S, { now, face }); g.restore();
      g.strokeStyle = '#d9d8d3'; g.lineWidth = 1; g.strokeRect(x + 0.5, top + 20.5, b.y.W - 1, b.y.H - 1); g.fillStyle = '#6b6b68'; g.font = F(600, 12); g.fillText(names[+now], x, top + 13);
    }
    y += (b.y.over ? 2 * (b.y.H + 30) : b.y.H + 30) + 14;
    for (const r of b.rows) { if (r.it) { g.beginPath(); g.arc(M + 11, y + 10, 11, 0, 7); g.fillStyle = INK[r.it.how]; g.fill(); g.fillStyle = '#fff'; g.font = F(700, 12); g.textAlign = 'center'; g.fillText(`${r.it.n}`, M + 11, y + 14.500); g.textAlign = 'left'; } g.fillStyle = r.it ? '#111211' : '#4c4c49'; g.font = F(400, 16); r.t.forEach((t, i) => g.fillText(t, M + 34, y + 15 + i * 21)); y += r.t.length * 21 + 9; }
    y += 20;
  }
  g.font = F(400, 11.500); g.fillStyle = '#8a8a86'; let x = M; for (const [how, t] of [['gone', 'gone'], ['new', 'new'], ['moved', 'moved or changed']]) { g.fillStyle = INK[how]; g.fillRect(x, H - 24, 10, 10); g.fillStyle = '#6b6b68'; g.fillText(t, x + 15, H - 15); x += 30 + g.measureText(t).width; } g.textAlign = 'right'; g.fillText('Left, right, up and down are as on this plan. Made in Stroom', W - M, H - 15);
  return cv;
}
export const wordsOf = ({ title, levels }) => [`What changed in ${title}`, ...levels.flatMap((l) => ['', l.name, ...l.L.map((it) => `${it.n}. ${it.say}`), ...l.rooms.map((t) => `- ${t}`)])].join('\n');
