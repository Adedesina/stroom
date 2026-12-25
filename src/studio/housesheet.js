// housesheet.js: a house, laid out at once (house.js). Pick a kind, type its size, and every wall, window, door and roof is there to change. Each card draws the front of the very house it lays out, to scale.
import { h } from './dom.js';
import { icon } from './icons.js';
import { STYLES, house } from '../house.js';
import { RULES } from '../rules.js';

const NS = 'http://www.w3.org/2000/svg', el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
// the front of a house as house() gives it: [corners in inches from the ground up, color], from the back to the front
export function frontOf(H) {
  const walls = [], roofs = [], open = [], posts = []; let z = 0; const box = (to, a, b, y0, y1, fill) => to.push([[[a, y0], [b, y0], [b, y1], [a, y1]], fill]);
  for (const { ops, height } of H.levels) {
    const by = new Map(ops.filter((q) => q.t === 'addWall').map((q) => [q.id, q])), faces = (w) => !!w && w.y1 === w.y2 && w.x2 > w.x1 && w.look?.face !== 'board', here = z;
    for (const w of by.values()) if (faces(w) && !w.stands) { const a = w.x1 * 6 - w.thick / 2, b = w.x2 * 6 + w.thick / 2, top = here + height - 12, c = w.look.cornice; box(walls, a, b, here - (here ? 12 : 0), top, w.look.color); if (c) box(open, a - 4, b + 4, top - c.h, top, w.look.trim); }
    for (const q of ops) {
      if (q.t === 'addMember' && q.kind === 'column') box(posts, q.el.at[0] * 6 - 5, q.el.at[0] * 6 + 5, here, here + 96, q.el.look?.color || '#f4f3ee');
      if (q.t === 'addWin' || q.t === 'addDoor') { const w = by.get(q.wall); if (!faces(w)) continue; const a = (w.x1 + q.s) * 6, b = a + q.width * 6, y0 = here + (q.sill ?? 0), y1 = here + q.head, tr = w.look?.trim || '#f4f3ee'; box(open, a - 3, b + 3, y0 - (q.sill ? 4 : 0), y1 + 5, tr); box(open, a, b, y0, y1, q.t === 'addWin' ? '#5f6c72' : q.up ? '#e2e1dc' : '#3b3f42'); if (q.make?.opens === 'hung') box(open, a, b, (y0 + y1) / 2 - 1.5, (y0 + y1) / 2 + 1.5, tr); }
      if (q.t !== 'addShape') continue; const s = q.shape, P = s.profile.pts.map((p) => p.p), X = P.map((p) => p[0]), Y = P.map((p) => p[1]), a = Math.min(...X), b = Math.max(...X), d = Math.max(...Y) - Math.min(...Y), y = here + s.at.o[2], color = s.look?.color || '#4a4f52'; if (s.chimney) { const c = []; box(c, a, b, y, y + s.h, color); walls.unshift(...c); continue; }
      if (s.as !== 'roof') continue; const k = s.slope, m = k.pitch / 12, e = k.over || 0, S = k.by || {}, lift = k.thick || 0, out = [], mid = (a + b) / 2, rise = ((b - a) / 2) * m;
      if (k.stands || S[2] === null) { out.push([[[a - e, y - e * m], [mid, y + rise + lift], [b + e, y - e * m]], color]); const wall = k.stands ? s.look?.trim || '#f4f3ee' : H.color; if (k.stands) box(out, a, b, y - k.stands.h, y, wall); out.push([[[a, y], [mid, y + rise], [b, y]], wall]); }
      else { const gable = S[1] === null, r = gable ? 0 : S[0]?.meets ? d : Math.min(d, b - a) / 2, run = S[0]?.meets ? d : gable ? d / 2 : r, f = gable ? k.rake || 0 : e, up = y + run * m + lift; out.push([[[a - f, y - e * m], [b + f, y - e * m], [b + (gable ? f : -r), up], [a + (gable ? -f : r), up]], color]); }
      roofs.push([k.stands ? Infinity : Math.max(...Y), out]);
    }
    z += height;
  }
  const g = [...walls, ...roofs.sort((p, q) => (p[0] === q[0] ? 0 : p[0] - q[0])).flatMap((q) => q[1]), ...open, ...posts], X = g.flatMap((q) => q[0].map((p) => p[0])), Y = g.flatMap((q) => q[0].map((p) => p[1])); return { g, x: [Math.min(...X), Math.max(...X)], y: [Math.min(...Y), Math.max(...Y)] };
}
function picOf(H, w, hh) { const F = frontOf(H), k = Math.min(w / (F.x[1] - F.x[0]), hh / (F.y[1] - F.y[0])), dx = (w - (F.x[1] - F.x[0]) * k) / 2, s = el('svg', { viewBox: `0 0 ${w} ${hh}`, 'aria-hidden': 'true' }); for (const [pts, fill] of F.g) s.append(el('polygon', { points: pts.map(([x, y]) => `${(dx + (x - F.x[0]) * k).toFixed(2)},${(hh - (y - F.y[0]) * k).toFixed(2)}`).join(' '), fill, stroke: fill, 'stroke-width': 0.4 })); return s; }

export function houseSheet(s, shut) {
  const o = (s.houseAsk ||= { style: 'row' }), S = s.api, body = h('div', { class: 'sheet-b hs' }), foot = h('div', { class: 'hs-f' }); const now = () => ({ ...STYLES[o.style], ...o });
  const cards = h('div', { class: 'hs-c', role: 'radiogroup', 'aria-label': 'Kind of house' }), big = h('div', { class: 'hs-p' }), sub = h('p', { class: 'hs-s' }), facts = h('p', { class: 'quiet', id: 'hsFacts' }), where = h('p', { class: 'quiet' });
  for (const k in STYLES) { const H = { ...house({ style: k }), color: STYLES[k].color }; cards.append(h('button', { class: 'hs-b', role: 'radio', 'data-k': k, onclick: () => { for (const q of ['w', 'd', 'floors', 'color']) delete o[q]; o.style = k; put(); } }, picOf(H, 84, 50), h('b', {}, STYLES[k].n))); }
  const num = (k, t, most, unit) => { const i = h('input', { id: `hs_${k}`, inputmode: 'decimal', autocomplete: 'off', 'aria-label': `${t}${unit ? ', feet' : ''}`, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') { i.onchange(); go(); } if (e.key === 'Escape') i.blur(); } }); i.onchange = () => { const v = parseFloat(i.value), [lo, top] = most(); if (Number.isFinite(v)) { const c = Math.min(top, Math.max(lo, k === 'floors' ? Math.round(v) : v)); if (c !== v) s.say(`${STYLES[o.style].n}: ${t.toLowerCase()} goes from ${lo} to ${top}${unit}`); o[k] = c; } put(); }; return [h('label', {}, t, i, unit), i]; };
  const [lw, iw] = num('w', 'Width', () => STYLES[o.style].wide, ' ft'), [ld, id] = num('d', 'Depth', () => STYLES[o.style].deep, ' ft'), [lf, inf] = num('floors', 'Floors', () => [STYLES[o.style].least || 1, STYLES[o.style].most], '');
  const ic = h('input', { type: 'color', id: 'hsColor', 'aria-label': 'Color of the outside', oninput: () => { o.color = ic.value; put(); } }), ia = h('input', { type: 'checkbox', id: 'hsAdd', onchange: () => { o.add = ia.checked; put(); } });
  let busy = false; const go = async () => { if (busy) return; busy = true; const q = now(), H = await S.layHouse({ style: o.style, w: q.w, d: q.d, floors: q.floors, color: q.color, add: !!o.add }).finally(() => { busy = false; }); if (!H) return; shut(); s.go('axon'); S.see3('whole'); s.say(`${H.name}: ${H.levels.length} floor${H.levels.length > 1 ? 's' : ''}. ${H.onLot ? 'It stands in the middle of the lot: move it to where it goes' : 'Every part can be changed. Rooms and stairs are yours to draw'}`); };
  const put = () => { const q = now(), H = { ...house({ style: o.style, w: q.w, d: q.d, floors: q.floors, color: q.color }), color: q.color }, F = H.facts, R = RULES.rowHouse.value; for (const b of cards.children) b.setAttribute('aria-checked', `${b.dataset.k === o.style}`); iw.value = q.w; id.value = q.d; inf.value = q.floors; ic.value = q.color; ia.checked = !!o.add; big.replaceChildren(picOf(H, 380, 150)); sub.textContent = STYLES[o.style].sub;
    facts.textContent = `${F.sf.toLocaleString('en-US')} sf over ${H.levels.length === 1 ? 'one floor' : `${H.levels.length} floors`}. ${F.columns ? `${F.columns} openings across. ` : ''}Glass and doors: ${Math.round(F.share * 100)}% of the front${o.style === 'row' ? `, where the Over-the-Rhine draft asks for ${Math.round(R.share[0] * 100)} to ${Math.round(R.share[1] * 100)}%` : ''}.`;
    where.textContent = o.style === 'row' ? 'The rhythm of windows, lintels and cornice follows the draft guideline for new buildings in Over-the-Rhine, Cincinnati. It is not a permit check.' : 'These are usual sizes from memory, not from a source. Change any of them.'; };
  body.append(cards, big, sub, h('div', { class: 'hs-n' }, lw, ld, lf, h('label', {}, 'Outside', ic)), h('label', { class: 'hs-a' }, ia, 'A modern addition at the back'), facts, where); foot.append(h('button', { class: 'go', id: 'hsGo', onclick: go }, 'Lay it out'), h('span', { class: 'quiet' }, S.empty() ? '' : 'The drawing you have is kept')); put();
  return [h('header', {}, h('h3', {}, 'A house'), h('button', { class: 'b sm', html: icon('close', { size: 18 }), 'aria-label': 'Close', 'data-tip': 'Close', onclick: shut })), body, foot];
}
