// garden.js: the garden's shelf and its card (2026-12-24). The shelf has two things on it: what the ground is laid with (lawn, bed, paving, gravel) and every plant there is (flora.js). Pick one,
// then point at the plan (groundtool.js says what a click there gives, before it is clicked). The card reads what a piece of ground knows of itself (ground.js); nothing on it is typed twice.
import { h } from './dom.js';
import { icon } from './icons.js';
import { Shelf } from './shelf.js';
import { GROUNDS, KINDS_OF_GROUND, landOf, growingOn, depthOf, levelOfGround } from '../ground.js';
import { drawGround, sfSay } from '../groundplan.js';
import { plantIn, cap, callIt } from '../plants.js';
import { isGrown } from '../trees.js';
import { fmtIn } from '../units.js';
import { plantingOf, nameOfKind, saidOfKind, kindSet, leaveOp } from '../planting.js';

const HOW = { lawn: 'Click open ground: it fills all that is left of the site', bed: 'Click a wall: a bed along it, open at the doors', paving: 'Click a door: a walk to the edge of the site', gravel: 'Click open ground, or drag just a part', site: 'Drag from corner to corner. With an address, Stroom knows the lot line' };
export const PLANT_SORTS = [['Trees', 'T'], ['Shrubs', 'S'], ['Flowers and grasses', 'H'], ['Climbers', 'C'], ['Bamboo', 'B'], ['Succulents', 'U'], ['Water plants', 'W']];
export class Garden extends Shelf {
  constructor(studio) {
    super(studio); this.garden = true; this.group = 'Trees'; this.input.placeholder = 'Find any plant'; this.input.setAttribute('aria-label', 'Find a plant by any name it has'); this.list.setAttribute('aria-label', 'Plants'); this.rooms.hidden = true;
    this.tiles = h('div', { class: 'grounds', role: 'group', 'aria-label': 'The ground' }, ...[...KINDS_OF_GROUND, 'site'].map((is) => h('button', { class: 'gt', 'data-ground': is, 'aria-pressed': 'false', 'data-tip': HOW[is], onclick: () => { studio.api.ground.take(is); if (studio.api.ground.is) this.hold(); }, onpointerenter: () => this.tip(is), onfocus: () => this.tip(is), onpointerleave: () => this.tell(null) }, h('canvas', { 'aria-hidden': 'true' }), h('span', {}, GROUNDS[is].name)))); this.br = h('div', { class: 'br' }); this.el.querySelector('.shelf-top').before(this.tiles, this.br); this.brushRow(); this.swatches(); this.chips(); this.lay();
  }
  // the brush: how wide, how close, and what is on it
  brushRow() {
    const S = this.s.api, B = S.brush(), word = (on, t, tip, f) => h('button', { class: 'tx', 'aria-pressed': `${on}`, 'data-tip': tip, onclick: f }, t); this.br.replaceChildren(h('span', { class: 'wds' }, word(!B.on, 'Place', 'Click for one, drag for a row', () => { S.brush({ on: false }); this.brushed(); }), word(B.on, 'Paint', 'Drag over the ground: trees, beds and lawn come up along the stroke', () => { S.brush({ on: true }); this.brushed(); })));
    if (!B.on) return; const i = h('input', { class: 'sz', id: 'brSize', value: `${B.ft}′`, 'aria-label': 'How wide the brush is', 'data-tip': 'How wide. [ and ] change it while you paint', spellcheck: 'false', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const v = parseFloat(e.target.value); if (v > 0) S.brush({ ft: v }); this.brushed(); } });
    this.br.append(h('label', {}, i, 'wide'), h('span', { class: 'wds' }, ...[['open', 'Open', 'Half a crown between them'], ['touch', 'Touching', 'As far apart as they grow wide'], ['close', 'Close', 'Crowns that grow into one another']].map(([k, t, tip]) => word(B.near === k, t, tip, () => { S.brush({ near: k }); this.brushed(); }))));
    this.br.append(h('span', { class: 'br-m' }, ...(B.mix.length ? B.mix.map((m) => h('button', { class: 'tx', 'data-tip': 'Take it off the brush', onclick: () => { const L = B.mix.filter((x) => x !== m); S.brush({ mix: L }); if (!L.length) S.disarm(); this.brushed(); } }, `${m.name} ×`)) : [h('span', { class: 'quiet' }, 'Click a plant to put it on the brush, Shift-click for more. Or click a ground above. The plants come back when you point at the tools')])));
  }
  brushed() { if (this.br) this.brushRow(); }
  // while something is on the brush the shelf steps aside as the pointer leaves it, and is back when it comes down to the tools
  hold() {
    const S = this.s.api, P = this.s.libP; if (!S.brush().on || !P) return super.hold(); if (this.holding) return; this.holding = true; const G = this.s.glass, g = G.panels.get(P); if (g) g.fades = true;
    const away = (v) => { if (P.classList.contains('aside') === v) return; P.classList.toggle('aside', v); for (const t of [0, 120, 300]) setTimeout(() => { G.fresh = true; G.touch(); }, t); }, held = () => this.s.libP === P && S.brush().on && (S.placing || S.ground?.is), mv = (e) => { if (e.buttons || !held()) return; const r = P.getBoundingClientRect(), on = !P.classList.contains('aside') && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top; away(!on && e.clientY < innerHeight - 90); };
    addEventListener('pointermove', mv, true); const look = () => { if (held()) return requestAnimationFrame(look); removeEventListener('pointermove', mv, true); this.holding = false; if (this.s.libP === P) away(false); }; requestAnimationFrame(look);
  }
  // a small piece of each, in the hand it has in the plan
  swatches() { const k = Math.min(2, devicePixelRatio || 1); for (const b of this.tiles.children) { const c = b.querySelector('canvas'), w = 58, d = 34, is = b.dataset.ground; c.width = w * k; c.height = d * k; c.style.cssText = `width:${w}px;height:${d}px`; const g = c.getContext('2d'); g.scale(k, k); const R = [[1, 1], [w - 1, 1], [w - 1, d - 1], [1, d - 1]]; if (is === 'site') { g.setLineDash([7, 3, 1.5, 3]); g.strokeStyle = '#111211'; g.lineWidth = 1.2; g.strokeRect(3, 3, w - 6, d - 6); } else drawGround(g, { is, rings: [R] }, { X: (x) => x, Y: (y) => y, S: 3 }); } }
  lay() { for (const b of this.tiles.children) b.setAttribute('aria-pressed', `${this.s.api.ground.is === b.dataset.ground}`); }
  tip(is) { this.foot.replaceChildren(h('b', {}, GROUNDS[is].name), h('span', { class: 'quiet' }, `${HOW[is]}.`)); }
  sorts() { return PLANT_SORTS.find(([n]) => n === this.group)?.[1]; }
  chips() { if (!this.garden) return; this.groups.replaceChildren(...PLANT_SORTS.map(([r]) => h('button', { class: 'tx', role: 'radio', 'aria-checked': `${this.group === r}`, onclick: () => { this.group = r; this.only = ''; if (this.q) this.q = this.input.value = ''; this.lit(); this.chips(); this.show(); this.list.scrollTo(0, 0); } }, r))); }
  show() { this.found = []; this.el.style.setProperty('--pc', `${this.set.size}px`); this.list.replaceChildren(h('p', { class: 'none' }, this.only === 'fav' ? 'Nothing starred yet. Rest on a plant and press its star.' : this.only ? 'Nothing planted yet.' : 'Looking')); this.inked = this.ink(); this.tell(null); this.s.glass.touch(); this.flora.shut(false); this.flora.add(); }
  paint() { this.inked = this.ink(); for (const c of this.list.querySelectorAll('.pc.pl')) this.flora.queue.push(c); this.flora.work(); }
  tell() { this.foot.replaceChildren(h('span', { class: 'quiet' }, this.flora?.note || 'Pick what goes on the ground, or a plant, then point at the plan')); }
}

// ---------- the card of a piece of ground ----------
const thin = (i) => (i < 24 ? `${+i.toFixed(3)} in` : fmtIn(i)), ft = (n) => `${n < 9.95 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n)} ft`, many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, soil = (c) => `${c < 9.95 ? c.toFixed(1) : Math.round(c)} cu yd`;
// every plant that stands in the drawing, as the ground sees it: its trunk and half of its grown crown, in cells
export const standing = (A) => (A?.furn || []).filter((q) => !q.f.hide && isGrown(q.f)).map((q) => { const pl = plantIn(q.f), now = Math.max(q.draw.w, q.draw.h) / 2, r = Math.max(now, pl?.w ? pl.w : 0); return { id: q.f.id, at: [q.draw.x + q.draw.w / 2, q.draw.y + q.draw.h / 2], r, name: pl ? callIt(pl) : q.def.name.toLowerCase() }; });
const tally = (L) => { const m = new Map(); for (const n of L) m.set(n, (m.get(n) || 0) + 1); return [...m].map(([n, k]) => (k > 1 ? `${k} ${n}` : n)).join(', '); };
export function groundCard(S, id, sh, a) {
  const land = landOf(S.solvedState || S.state), q = land?.by.get(id), is = sh.ground.is, put = (set, label, more = {}) => S.commit({ t: 'setShape', id, set: { ground: { ...sh.ground, ...set }, ...more }, label }), lines = [];
  const kinds = { on: is, L: KINDS_OF_GROUND.map((k) => [k, GROUNDS[k].name]), f: (k) => k !== is && put({ is: k }, `${q?.name || 'Ground'} becomes ${k}`, { h: -depthOf(k) }) }, name = { l: 'Name', v: sh.name || '', f: (t) => S.commit({ t: 'setShape', id, set: { name: t.trim().slice(0, 40) || null }, label: 'Named a piece of ground' }) };
  // one number for the whole site: how far the ground lies below the floor
  const low = { l: 'Below the floor', v: fmtIn(-levelOfGround(S.state)), f: (t) => { const i = a.inch(t); if (!(i >= 0 && i <= 240)) return S.toast('Type how far the ground lies below the floor, 0 to 20 ft'); S.commit({ t: 'setSite', set: { ground: i ? -i : undefined }, label: `Ground ${fmtIn(i)} below the floor` }); } };
  if (is === 'site') { const s = land?.sums; return { key: id, t: 'Edge of the site', sub: s ? sfSay(s.site) : '', fields: [low], own: true, lines: s ? sums(s) : [], bad: [], acts: [a.lock, a.del] }; }
  if (!q) return { key: id, t: sh.name || GROUNDS[is].name, sub: 'wholly covered', kinds, fields: [], own: true, lines: [{ t: 'Another piece, or the house, lies over all of it.' }], bad: [], acts: [{ i: 'front', t: 'Put on top', f: () => top(S, id) }, a.del].filter(Boolean) };
  const P = standing(S.solved || S.A), g = growingOn(land, P), by = new Map(P.map((p) => [p.id, p])), here = P.filter((p) => g.on[p.id] === id), over = (g.over[id] || []).map((o) => by.get(o.id));
  if (here.length) lines.push({ l: 'On it', t: cap(tally(here.map((p) => p.name))), ids: here.map((p) => p.id) }); if (over.length) lines.push({ l: 'Reaching over', t: cap(tally(over.map((p) => p.name))), ids: over.map((p) => p.id) });
  const planted = plantingOf(S.state)?.beds.get(id), plants = is === 'bed' ? (sh.ground.mix || []).map((k) => { const n = planted?.L.filter((p) => p.k === k.id).length || 0, note = planted?.notes[k.id], s = planted?.wide[k.id]; return { id: k.id, name: nameOfKind(k), n, typed: k.n > 0, tip: { hangs: 'Grown, it is wider than its place: it hangs over the edge', close: `${ft((s || 0) / 2)} apart, closer than they grow`, fewer: 'No more fit', none: 'There is no room for it here' }[note] || (s ? `${ft(s / 2)} apart` : ''), bad: note === 'none' || note === 'fewer', under: !!k.under, set: (v) => { const i = parseInt(v, 10); if (/^\s*$/.test(v)) return S.commit(kindSet(S.state, id, k.id, { n: null }, `${nameOfKind(k)}: as many as fit`)); if (!(i > 0 && i < 5000)) return S.toast('Type how many, or clear it for as many as fit'); S.commit(kindSet(S.state, id, k.id, { n: i }, `${i} ${saidOfKind(k)}`)); }, below: () => S.commit(kindSet(S.state, id, k.id, { under: !k.under }, k.under ? `${nameOfKind(k)}: its own share` : `${nameOfKind(k)} under the rest`)), out: () => S.commit(leaveOp(S.state, id, k.id)) }; }) : null;
  if (is === 'bed' && !plants.length) lines.push({ t: 'Plants to choose: drag one from the Garden shelf into it.' });
  const around = q.edges.reduce((s, e) => s + e.ft, 0); lines.push({ l: `Around it, ${ft(around)}`, t: q.edges.map((e) => `${e.name} ${ft(e.ft)}`).join(', ') });
  lines.push({ l: 'Laid of', t: q.layers.map((l) => `${thin(l.in)} ${l.say.toLowerCase()} (${soil(l.cuyd)})`).join(', ') }); if (land.lot) lines.push(...sums(land.sums));
  if (S.ui && a.wide) lines.push({ l: 'Note', t: 'Thicknesses are typical ones, to verify with your spec.' });
  const fields = a.wide ? [name, ...(is === 'bed' ? [{ l: 'Soil', v: fmtIn(sh.ground.deep || 24), f: (t) => { const i = a.inch(t); if (!(i >= 4 && i <= 120)) return S.toast('Type a depth of soil from 4 in to 10 ft'); put({ deep: i }, `Soil ${fmtIn(i)} deep`, { h: -(3 + i) }); } }] : []), low, { l: 'Why', v: sh.ground.why || '', f: (t) => put({ why: t.trim().slice(0, 200) || undefined }, 'Said why it is here') }] : sh.ground.why ? [] : [];
  if (sh.ground.why) lines.unshift({ l: 'Why', t: sh.ground.why }); return { key: id, t: q.name, sub: sfSay(q.sf), kinds, plants, fields, own: true, lines, bad: [], acts: [{ i: 'front', t: 'Put on top', f: () => top(S, id) }, ...(sh.ground.to || sh.ground.on?.door ? [] : [a.copy]), a.hide, a.lock, a.del] };
}
const sums = (s) => [{ l: `Site, ${sfSay(s.site)}`, t: [['house', s.house], ['walls and what stands there', s.walls], ...KINDS_OF_GROUND.map((k) => [k === 'bed' ? 'beds' : k, s[k]]), ['not laid yet', s.left]].filter(([, v]) => v > 0.5).map(([n, v]) => `${n} ${sfSay(v)}`).join(', ') }];
const top = (S, id) => { const z = 1 + Object.values(S.state.shapes || {}).reduce((m, x) => Math.max(m, x.ground?.z ?? 0), 0); S.commit({ t: 'setShape', id, set: { ground: { ...S.state.shapes[id].ground, z, top: true } }, label: 'Put on top' }); };
export { icon, many };
