// sunday.js: the day, in 3D. Four reading cards stand under the drawing's name, and the 3D tray carries the day strip: the sun's
// height through the chosen day, and under it when the sun gets into the building (solid) or would, but a neighbour is in the way
// (hatched). Drag along it, or play it, and the 3D sun and its shadows move. Every number is worked out from the drawing, the real
// sun at the site (sun.js) and the real buildings around it (shade.js). Nothing here is a sample.
import { h, read, write, clamp } from './dom.js';
import { icon } from './icons.js';
import { tick } from './sound.js';
import { SEASONS, sunAt, sunTimes, clock } from '../sun.js';
import { intersect, ringArea } from '../walls.js';
import { neighboursOf, shadowsOf, shadedBy } from '../shade.js';

const STEP = 15, FROM = 240, TO = 1320;      // the day is read every 15 minutes; the strip runs from 4 am to 10 pm
const WORD = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };
const way = (az) => WORD[['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((az % 360) + 360) % 360) / 45) % 8]];
const hm = (m) => { m = Math.round(m); const a = Math.floor(m / 60), b = m % 60; return a && b ? [`${a}`, 'h', ` ${b}`, 'm'] : a ? [`${a}`, 'h'] : [`${b}`, 'm']; };
const hmT = (m) => hm(m).join('');
const sf = (n) => Math.round(n).toLocaleString('en-US');
const FONT = (n, w = 500) => `${w} ${n}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
const area = (P) => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(s / 2); };
const inPoly = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k; } return k; };
const SQFT = 0.25;      // one plan square is half a foot by half a foot

// ---- what the day holds, for one drawing and one day: worked out a few moments at a time, so that a large floor never holds the page ----
export class SunDay {
  constructor(S) { this.S = S; this.on = new Set(); }
  want() {
    const S = this.S, A = S.A, se = S.ui.sun.season; if (!A || (this.A === A && this.se === se)) return this;
    this.A = A; this.se = se; const run = (this.run = {}), SE = SEASONS[se], T = (this.T = sunTimes(A.site, SE));
    this.L = []; this.rooms = new Float64Array(A.rooms.length); this.months = new Array(12).fill(null); this.done = false;
    const steps = []; if (T.rise != null && T.set != null) for (let m = Math.ceil(T.rise / STEP) * STEP; m <= T.set; m += STEP) steps.push(m);
    let i = 0, mo = 0, mq = null;
    const more = () => {
      if (this.run !== run) return; const t0 = performance.now();
      while (performance.now() - t0 < 22) {
        if (i < steps.length) {
          const m = steps[i++], q = A.sunRooms(sunAt(A.site, SE, m)); let on = 0, bare = 0;
          for (let r = 0; r < q.on.length; r++) { on += q.on[r]; bare += q.bare[r]; if (q.on[r] > 0) this.rooms[r] += STEP; }
          this.L.push([m, on, bare]); continue;
        }
        if (mo < 12) {      // the 21st of every month, an hour at a time, every third square
          if (!mq) { const d = { key: `m${mo + 1}d21`, m: mo + 1, d: 21 }, t = sunTimes(A.site, d); mq = { d, m: t.rise == null ? 1e9 : Math.ceil(t.rise / 60) * 60 + 30, end: t.set ?? 0, n: 0 }; }
          if (mq.m <= mq.end) { const q = A.sunRooms(sunAt(A.site, mq.d, mq.m), 3); if (q.on.some((v) => v > 0)) mq.n += 60; mq.m += 60; continue; }
          this.months[mo++] = mq.n; mq = null; continue;
        }
        break;
      }
      this.done = i >= steps.length && mo >= 12; for (const f of this.on) f();
      if (!this.done) setTimeout(more, 0);
    };
    setTimeout(more, 0); return this;
  }
  count() { const T = this.T; return T?.rise == null || T.set == null ? 0 : Math.floor((T.set - Math.ceil(T.rise / STEP) * STEP) / STEP) + 1; }
  // minutes with sun inside; minutes a neighbour takes away
  inside() { let a = 0, b = 0; for (const [, on, bare] of this.L || []) { if (on > 0) a += STEP; else if (bare > 0) b += STEP; } return { a, b }; }
}

// ---- the four reading cards ----
export class Readings {
  constructor(s) { this.s = s; this.S = s.api; this.els = []; this.day = s.sunday; this.day.on.add(() => this.paint()); }
  get wanted() { return this.s.mode === 'axon' && !this.s.night && !this.s.solo && !this.s.sheetP && !['job', 'level'].includes(this.s.menuK) && read('readings', !this.s.slim); }      // a panel or a menu that opens in their corner has it to itself
  sync() {
    if (!this.wanted) return this.hide();
    if (!this.els.length) this.build();
    this.day.want(); this.paint();
  }
  build() {
    const card = (id, k) => { const el = this.s.panel(`rd rd-${id}`, 'text', [h('div', { class: 'rk' }, k), h('div', { class: 'rv' }), h('div', { class: 'rs' })], { label: k.textContent || k }); el.id = `sRead-${id}`; return el; };
    const sunK = h('span', {}, h('span', { class: 'ri', html: icon('sun', { size: 15 }) }), h('span', { class: 'rt' }, 'Sun now'));
    this.els = [card('now', sunK), card('in', 'Sun inside, all day'), card('lot', 'Lot covered'), card('nb', 'Neighbours')];
    this.bars = h('canvas', { class: 'rb', role: 'img', 'aria-label': 'Hours of sun inside, on the 21st of every month' }); this.els[1].insertBefore(this.bars, this.els[1].lastChild);
    this.s.stood();
  }
  hide() { if (!this.els.length) return; for (const el of this.els) this.s.drop(el); this.els = []; this.s.stood(); }
  set(i, v, sub, hidden = false) { const el = this.els[i]; if (!el) return; el.hidden = hidden; const [rv, rs] = [el.querySelector('.rv'), el.querySelector('.rs')]; rv.replaceChildren(...v.map((t, j) => (j % 2 ? h('small', {}, t) : t))); rs.textContent = sub; el.setAttribute('aria-label', `${el.querySelector('.rk').textContent}: ${v.join('')}. ${sub}`); }
  paint() {
    if (!this.els.length) return; const S = this.S, A = S.A, u = S.ui, SE = SEASONS[u.sun.season], D = this.day; if (!A) return;
    // the sun now
    const m = u.sun.minutes, n = sunAt(A.site, SE, m), T = D.T || sunTimes(A.site, SE), [t, ap] = clock(m).split(' ');
    this.els[0].querySelector('.rt').textContent = `Sun now · ${SE.label}`;
    this.set(0, [t, ap], n.up ? `${Math.round(n.alt)}° high, from the ${way(n.az)}` : T.rise == null ? 'Down all day' : m < T.rise ? `Down · rises ${clock(T.rise)}` : `Down · set at ${clock(T.set)}`);
    // the sun inside
    const R = A.rooms.filter((r) => !r.out);
    if (!R.length) this.set(1, ['–'], 'Draw a room to see its sun');
    else {
      const { a, b } = D.inside(), best = R.map((r) => [r, D.rooms?.[A.rooms.indexOf(r)] || 0]).sort((x, y) => y[1] - x[1])[0], ok = D.L && D.L.length >= D.count();
      const sub = !ok ? 'Working out the day…' : !a ? (b ? `A neighbour keeps it out for ${hmT(b)}` : (Object.values(S.state.wins || {}).some((o) => S.state.walls[o.wall]?.stands) ? 'Through the windows in the walls. Those of dormers are not counted yet' : 'No window lets the sun in today')) : `Most: ${best[0].name} ${hmT(best[1])}${b ? ` · neighbours take ${hmT(b)}` : ''}`;
      // only windows are counted: say so when the roof is open somewhere, or "None" would be wrong
      this.set(1, a ? hm(a) : ['None'], ok && S.roofOpen() ? `${a ? `${sub}. ` : 'Through windows. '}The opening in the roof is not counted yet` : sub);
    }
    this.drawBars(SE);
    // the lot and the neighbours, when there is a site
    const G = u.siteGeo, lot = G?.lot?.P;
    if (!lot) { this.set(2, ['–'], '', true); this.set(3, ['–'], '', true); this.place(); return; }
    const lotA = area(lot) * SQFT, fp = S.footprint(), on = G.others?.length ? intersect(fp, [lot]) : fp, built = Math.abs(on.reduce((s, P) => s + (G.others?.length ? ringArea(P) : area(P)), 0)) * SQFT;
    this.set(2, [`${Math.round((built / lotA) * 100)}`, '%'], `${sf(built)} of ${sf(lotA)} SF`);
    const nb = neighboursOf(G), top = nb.reduce((x, b) => (b.hFt > (x?.hFt || 0) ? b : x), null), k = this.noon(G, nb, lot, SE);
    this.set(3, [`${nb.length}`], `${top ? `Tallest ${top.storeys ? `${top.storeys} storeys` : `${Math.round(top.hFt)} ft`}` : 'None'} · ${k ? `${k} shade${k === 1 ? 's' : ''} the lot at noon` : 'none shade the lot at noon'}`);
    this.place();
  }
  // one under the other, under the drawing's name
  place() { const r = this.s.rect(this.s.home); let y = r.y + r.h + 10; for (const el of this.els) { if (el.hidden) continue; el.style.left = `${r.x}px`; el.style.top = `${y}px`; y += el.offsetHeight + 8; } this.s.stood(); }
  // how many of the buildings around cast a shadow onto the lot at noon on the chosen day
  noon(G, nb, lot, SE) {
    const key = `${SE.key}|${G.lot.id}|${nb.length}`; if (this.nk === key) return this.nv;
    const X = lot.map((p) => p[0]), Y = lot.map((p) => p[1]), box = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)];
    const Sh = shadowsOf(nb, sunAt(this.S.A.site, SE, 720), 0, box), hit = new Set();
    for (let x = box[0] + 1; x < box[2]; x += 4) for (let y = box[1] + 1; y < box[3]; y += 4) if (inPoly(lot, x, y)) for (const s of Sh) if (!hit.has(s.b) && shadedBy([s], x, y)) hit.add(s.b);
    this.nk = key; this.nv = hit.size; return hit.size;
  }
  drawBars(SE) {
    const c = this.bars, w = 204, hh = 34, d = Math.min(3, devicePixelRatio || 1); c.style.width = `${w}px`; c.style.height = `${hh}px`;
    if (c.width !== w * d) { c.width = w * d; c.height = hh * d; } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, hh);
    const M = this.day.months || [], top = Math.max(60, ...M.filter((v) => v != null)), bw = w / 12;
    g.fillStyle = getComputedStyle(this.els[1]).color;
    for (let i = 0; i < 12; i++) { const v = M[i], x = i * bw + 1.5, cur = i + 1 === SE.m; g.globalAlpha = v == null ? 0.12 : cur ? 1 : 0.42; const bh = v == null ? 3 : Math.max(2, (v / top) * (hh - 11)); g.fillRect(x, hh - 9 - bh, bw - 3, bh); }
    g.globalAlpha = 0.7; g.font = FONT(8.5); g.textAlign = 'center'; 'JFMAMJJASOND'.split('').forEach((q, i) => g.fillText(q, i * bw + bw / 2, hh - 0.5)); g.globalAlpha = 1;
  }
}

// ---- the day strip, in the 3D tray ----
export class Strip {
  constructor(tray) {
    const s = tray.s, S = tray.S, u = S.ui; this.t = tray; this.s = s; this.S = S; this.day = s.sunday;
    this.pl = tray.btn('play', 'Play the day', () => this.play(), '', { id: 'sDayPlay' });
    this.se = tray.words('Day of the year', SEASONS.map((q, i) => [i, q.label, () => { this.stop(); u.sun.season = i; S.sunMoved(); this.draw(); s.reads?.sync(); }, `The sun on ${q.label}`]), 'three');
    this.cv = tray.sheet(560, 74, 'The sun through the day'); this.cv.id = 'sDay'; this.cv.classList.add('day-cv');
    const at = (ev) => { const r = this.cv.getBoundingClientRect(); return Math.round((FROM + clamp((ev.clientX - r.left - 8) / (r.width - 16), 0, 1) * (TO - FROM)) / 5) * 5; };
    this.cv.addEventListener('pointerdown', (ev) => { this.cv.setPointerCapture(ev.pointerId); this.pull = true; this.stop(); this.to(at(ev)); });
    this.cv.addEventListener('pointermove', (ev) => this.pull && this.to(at(ev)));
    this.cv.addEventListener('pointerup', () => { this.pull = false; });
    this.cv.tabIndex = 0; this.cv.setAttribute('role', 'slider'); this.cv.setAttribute('aria-valuemin', FROM); this.cv.setAttribute('aria-valuemax', TO);
    this.cv.addEventListener('keydown', (e) => { const d = { ArrowRight: 15, ArrowLeft: -15, ArrowUp: 60, ArrowDown: -60 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); this.stop(); this.to(clamp(u.sun.minutes + d, FROM, TO)); });
    this.el = h('div', { class: 'day-r' }, this.pl, this.se, this.cv);
    this.redraw = () => this.draw(); this.day.on.add(this.redraw);
  }
  start() { this.was = this.S.ui.lens.sun; this.S.lens({ sun: true }); }      // the sun lens makes the 3D key light the real sun
  to(m) { const S = this.S; if (m === S.ui.sun.minutes) return; S.ui.sun.minutes = m; S.sunMoved(); this.draw(); this.s.reads?.paint(); }
  play() {
    const S = this.S, u = S.ui; if (this.timer) return this.stop(); const T = this.day.T || sunTimes(S.A.site, SEASONS[u.sun.season]); tick();
    const a = Math.max(FROM, Math.floor(((T.rise ?? 360) - 30) / 10) * 10), b = Math.min(TO, (T.set ?? 1080) + 30); if (u.sun.minutes >= b || u.sun.minutes < a) u.sun.minutes = a;
    this.pl.innerHTML = icon('pause', { size: 22 }); this.pl.setAttribute('aria-label', 'Pause');
    this.timer = setInterval(() => { if (u.sun.minutes + 10 > b) return this.stop(); this.to(u.sun.minutes + 10); }, 110);
  }
  stop() { clearInterval(this.timer); this.timer = 0; this.pl.innerHTML = icon('play', { size: 22 }); this.pl.setAttribute('aria-label', 'Play the day'); }
  close() { this.stop(); this.day.on.delete(this.redraw); this.S.lens({ sun: this.was }); }
  draw() {
    const S = this.S, A = S.A, u = S.ui; if (!A) return; this.day.want(); this.se.pick(u.sun.season);
    const SE = SEASONS[u.sun.season], T = this.day.T || sunTimes(A.site, SE), g = this.cv.open(), W = 560, x = (m) => 8 + ((m - FROM) / (TO - FROM)) * (W - 16), base = 46, ink = g.fillStyle;
    this.cv.setAttribute('aria-valuenow', u.sun.minutes); this.cv.setAttribute('aria-valuetext', `${clock(u.sun.minutes)}, ${SE.label}`);
    // the sun's height, to scale against the year's highest at this place (21 June, noon)
    const hi = Math.max(10, sunAt(A.site, SEASONS[2], 780).alt, sunAt(A.site, SEASONS[2], 720).alt), y = (alt) => base - (Math.max(0, alt) / hi) * 34;
    g.globalAlpha = 0.45; g.fillRect(8, base, W - 16, 1); g.globalAlpha = 1;
    const arc = new Path2D(); let first = true; for (let m = FROM; m <= TO; m += 5) { const p = sunAt(A.site, SE, m); if (!p.up) continue; const X = x(m), Y = y(p.alt); if (first) { arc.moveTo(X, base); first = false; } arc.lineTo(X, Y); }
    if (!first) { const fill = new Path2D(arc); fill.lineTo(x(T.set ?? TO), base); fill.closePath(); g.globalAlpha = 0.1; g.fill(fill); g.globalAlpha = 1; g.lineWidth = 1.6; g.stroke(arc); }
    // when the sun gets in: solid; when a neighbour keeps it out: hatched
    const L = this.day.L || [], bw = ((W - 16) * STEP) / (TO - FROM);
    for (const [m, on, bare] of L) {
      const X = x(m) - bw / 2;
      if (on > 0) { g.globalAlpha = 0.85; g.fillRect(X, base + 4, bw + 0.4, 7); }
      else if (bare > 0) { g.save(); g.beginPath(); g.rect(X, base + 4, bw + 0.4, 7); g.clip(); g.globalAlpha = 0.7; g.lineWidth = 1; g.beginPath(); for (let k = -8; k < bw + 8; k += 3.2) { g.moveTo(X + k, base + 11); g.lineTo(X + k + 7, base + 4); } g.stroke(); g.restore(); }
    }
    // hours
    g.font = FONT(10); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let m = 360; m <= 1260; m += 120) { g.globalAlpha = 0.45; g.fillRect(x(m) - 0.5, base - 3, 1, 3); g.globalAlpha = 0.8; g.fillText(m === 720 ? 'noon' : clock(m).replace(':00', ''), x(m), 72); }
    g.globalAlpha = 0.9; g.font = FONT(10, 600);
    // on a long day there is little room beside the line: the words then move in, over the line, and are not cut off
    const word = (t, X) => { const w = g.measureText(t).width, at = Math.max(2, Math.min(X, W - w - 2)); g.fillText(t, at, base - (Math.abs(at - X) > 1 ? 13 : 6)); return w; }; g.textAlign = 'left';
    if (T.rise != null) { const t = `rises ${clock(T.rise)}`; word(t, x(T.rise) - 4 - g.measureText(t).width); } if (T.set != null) word(`sets ${clock(T.set)}`, x(T.set) + 4);
    // now: a line and the sun on the arc
    const n = sunAt(A.site, SE, u.sun.minutes), X = x(u.sun.minutes); g.globalAlpha = 1; g.fillStyle = ink; g.fillRect(X - 1, 4, 2, base + 10);
    g.beginPath(); g.arc(X, n.up ? y(n.alt) : base, 6.5, 0, 7); g.fill(); g.globalAlpha = 0.25; g.beginPath(); g.arc(X, n.up ? y(n.alt) : base, 11, 0, 7); g.fill(); g.globalAlpha = 1;
    const { a, b } = this.day.inside(), ok = L.length >= this.day.count();
    this.t.tell(!A.rooms.some((r) => !r.out) ? 'Draw a room, and its sun shows here through the day' : !ok ? 'Working out the day…' : `Solid: the sun gets in, ${hmT(a)} in all${b ? `. Hatched: a neighbour keeps it out, ${hmT(b)}` : ''}. Drag to move the sun`);
  }
}
