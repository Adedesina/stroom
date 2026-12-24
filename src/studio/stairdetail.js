// stairdetail.js: the stair's detail view, a page over the drawing (2026-12-23). docs/geometry/STAIRS.md, section 7. staircut.js cuts the solids and draws the page; this shows it,
// says what is pointed at, and changes its numbers: with the very fields the stair's card has (stairmake.js), so there is one way to do it, and undo takes each back.
import { h } from './dom.js';
import { icon } from './icons.js';
import { Card } from './card.js';
import { makeGroups, groupsOn } from './stairmake.js';
import { partsFor } from '../stairdraw.js';
import { fmtIn, parseLength } from '../units.js';
import { stairSummary } from '../stairs.js';
import { cutsOf, pageOf, sizesOf, volumeOf, kindOf, matName, said, GROUPS, INK } from './staircut.js';

const CSS = `
.studio .sd { position: absolute; top: 0; right: 0; bottom: 0; z-index: 20; width: min(100%, max(1000px, 100% - 302px)); display: grid; grid-template-rows: auto minmax(0, 1fr); background: ${INK.light.paper}; color: ${INK.light.ink}; --ink: ${INK.light.ink}; --quiet: ${INK.light.mid}; --on-ink: #fff; box-shadow: 0 0 0 1px rgba(17,18,17,.12), -18px 0 50px rgba(17,18,17,.14); pointer-events: auto; animation: sd-in .22s cubic-bezier(.2,.8,.25,1); user-select: none; -webkit-user-select: none; }
.studio .sd.night { background: ${INK.dark.paper}; color: ${INK.dark.ink}; --ink: ${INK.dark.ink}; --quiet: ${INK.dark.mid}; --on-ink: #111211; box-shadow: 0 0 0 1px rgba(255,255,255,.14), -18px 0 50px rgba(0,0,0,.4); }
@keyframes sd-in { from { opacity: 0; transform: translateX(26px); } }
.studio .sd-bar { display: flex; align-items: center; gap: 4px; min-height: 52px; padding: 4px 12px 4px 24px; border-bottom: 1px solid color-mix(in srgb, var(--ink) 12%, transparent); overflow-x: auto; scrollbar-width: none; } .studio .sd-bar > * { flex: none; } .studio .sd-bar .sp { flex: 1; } .studio .sd-bar .rule { align-self: center; height: 18px; margin: 0 6px; }
.studio .sd-bar .b { width: 34px; height: 34px; } .studio .sd-bar .tx { height: 34px; } .studio .sd-bar .tx[aria-pressed=false] { opacity: .78; } .studio .sd-step { min-width: 82px; text-align: center; font-weight: 500; }
.studio .sd-page { position: relative; overflow: auto; overscroll-behavior: contain; outline-offset: -3px; } .studio .sd-page svg { display: block; } .studio .sd-page svg text { pointer-events: none; }
.studio .sd .pt, .studio .sd .key { cursor: pointer; } .studio .sd .pt.hot { stroke: var(--ink); stroke-width: 2.6px; } .studio .sd .key.hot rect { fill: color-mix(in srgb, var(--ink) 8%, transparent); } .studio .sd .key { outline: none; } .studio .sd .key:focus-visible rect { stroke: var(--ink); stroke-width: 1.5; }
.studio .sd-tip { position: absolute; left: 0; top: 0; z-index: 2; max-width: 250px; padding: 8px 11px 9px; border-radius: 10px; background: var(--ink); color: var(--on-ink); font-size: 12px; line-height: 1.45; pointer-events: none; } .studio .sd-tip b { display: block; font-weight: 600; } .studio .sd-tip span { opacity: .82; }
.studio .sd-ed { position: absolute; z-index: 3; width: 256px; max-height: calc(100% - 76px); overflow: auto; padding: 14px 16px; border-radius: 16px; background: ${INK.light.paper}; box-shadow: 0 0 0 1px rgba(17,18,17,.14), 0 14px 40px rgba(17,18,17,.22); } .studio .sd.night .sd-ed { background: #232528; box-shadow: 0 0 0 1px rgba(255,255,255,.18), 0 14px 40px rgba(0,0,0,.5); }
.studio .sd-ed header { display: flex; align-items: start; gap: 8px; margin-bottom: 4px; } .studio .sd-ed h3 { flex: 1; font-weight: 600; } .studio .sd-ed h3 small { display: block; font-weight: 400; font-size: 12px; color: var(--quiet); } .studio .sd-ed header .b { margin: -5px -8px 0 0; }
.studio .sd-none { padding: 80px 40px; max-width: 46ch; margin: auto; text-align: center; }
.studio:has(.sd) > .panel:not(.home) { visibility: hidden; scale: 0; transition: none; }
@media (max-width: 1240px) { .studio .sd { width: 100%; } }
`;
const inch = (t) => (/^\s*-?\d+(\.\d+)?\s*$/.test(t) ? parseFloat(t) : parseLength(t)?.inches ?? NaN), typing = (t) => !!t?.matches?.('input, select, textarea');

// open it for a stair: the one given, the one held, or the only one that is made of real parts
export function openDetail(s, id = null) {
  const S = s.api, all = Object.values(S.state.stairs || {}).filter((q) => q.build); id ||= S.held('stair') || (all.length === 1 ? all[0].id : null); if (s.detail) return s.detail.close();
  if (!id) return s.say(all.length ? 'Pick a stair first, then look at its detail' : 'Draw a stair first, then look at its detail'); if (!S.state.stairs[id].build) return s.say('This stair is plain steps. Give it a look on the Make page, and its detail can be drawn');
  s.shutMenu(); s.shutFind(); if (s.mode === 'elev') s.go('plan'); if (!S.ids().includes(id)) S.select([id]); s.detail = new StairDetail(s, id); return s.detail;
}

export class StairDetail {
  constructor(s, id) {
    this.s = s; this.id = id; this.hide = new Set(); this.sizes = true; this.from = document.activeElement; if (!document.getElementById('sd-css')) document.head.append(h('style', { id: 'sd-css' }, CSS));
    const pl = this.pl(), c = pl.flights || [], at = c.indexOf(Math.max(...c)); this.step = this.pin = Math.max(1, c.slice(0, at).reduce((a, b) => a + b, 0) + Math.ceil((c[at] || pl.n) / 2));
    const on = (k, t, f, get) => h('button', { class: 'tx', 'data-f': k, 'aria-pressed': `${get()}`, onclick: (e) => { f(); e.currentTarget.setAttribute('aria-pressed', `${get()}`); this.draw(true); } }, t), b = (i, t, f, key = '') => h('button', { class: 'b sm', html: icon(i, { size: 20 }), 'data-tip': t, 'data-key': key, 'aria-label': t, onclick: f });
    this.says = h('span', { class: 'sd-step', 'aria-live': 'polite' }); this.page = h('div', { class: 'sd-page' }); this.tip = h('div', { class: 'sd-tip', hidden: true }); this.ed = h('div', { class: 'sd-ed', hidden: true, role: 'group', 'aria-label': 'Its sizes' });
    this.el = h('section', { class: 'sd', role: 'dialog', 'aria-label': 'Stair detail', tabindex: '-1' }, h('div', { class: 'sd-bar' }, ...GROUPS.map(([k, t]) => on(k, t, () => (this.hide.has(k) ? this.hide.delete(k) : this.hide.add(k)), () => !this.hide.has(k))), h('i', { class: 'rule' }), on('sizes', 'Sizes', () => (this.sizes = !this.sizes), () => this.sizes), h('span', { class: 'sp' }), b('back', 'The step before', () => this.go(-1), '←'), this.says, b('next', 'The next step', () => this.go(1), '→'), h('i', { class: 'rule' }), h('button', { class: 'tx', id: 'sdSvg', 'data-tip': 'Save the page as a drawing', onclick: () => this.save('svg') }, 'SVG'), h('button', { class: 'tx', id: 'sdPng', 'data-tip': 'Save the page as a picture', onclick: () => this.save('png') }, 'PNG'), b('close', 'Close', () => this.close(), 'Esc')), this.page, this.tip, this.ed);
    // the card's own fields, on this page: what is tried while a name is pulled is drawn here too
    const me = this; this.api = Object.create(s.api, { tryStair: { value: (op) => { const p = s.api.tryStair(op); me.live(p); return p; } } }); this.fields = Object.assign(Object.create(Card.prototype), { s: { api: this.api }, show: () => this.edit() });
    this.page.addEventListener('pointermove', (e) => this.over(e)); this.page.addEventListener('pointerleave', () => this.leave()); this.page.addEventListener('click', (e) => this.pick(e)); this.page.addEventListener('focusin', (e) => { const g = e.target.closest?.('.key'); if (g?.matches(':focus-visible')) this.hot(g.dataset.p, true); });
    s.stage.append(this.el); (this.ro = new ResizeObserver(() => this.draw())).observe(this.page); this.draw(true); this.el.focus({ preventScroll: true }); this.beside();
  }
  pl() { return (this.s.api.solved?.stairs || []).find((q) => q.id === this.id); }
  // the drawing goes to what is left of the window, so that it is seen to follow; it goes back when this closes
  beside() { const s = this.s, S = s.api, left = innerWidth - this.el.offsetWidth; if (s.mode !== 'plan' || left < 220) return; this.was = { ...(s.goal || S.view) }; this.now = S.fitted({ L: 20, R: this.el.offsetWidth + 20, top: 76, bot: 90, pad: 8 }); s.fly(this.now); }
  close() { const s = this.s; if (s.detail !== this) return; s.detail = null; this.ro.disconnect(); this.el.remove(); const v = s.api.view; if (this.was && Math.abs(v.scale - this.now.scale) < 0.02) s.fly(this.was); s.sync(); s.held(); if (this.from?.isConnected && this.from !== document.body) this.from.focus({ preventScroll: true }); }
  // something changed: the stair, the look, or nothing that matters here. A menu opened beside it (the drawing, the levels) cannot be seen while this page is up, so the page makes way
  sync() { const p = this.pl(); if (!p?.build || !this.s.api.state.stairs?.[this.id] || this.s.menuP) return this.close(); if (this.fields.held) return; this.draw(); if (this.part) this.edit(); }
  cuts(pl, draft) { try { return cutsOf(pl, draft, draft ? null : partsFor(pl)); } catch (e) { console.error(e); return { say: 'This stair could not be cut open' }; } }
  opts(w, hh, dark) { const S = this.s.api, st = S.state.stairs[this.id], up = S.above(), pl = this.shown; return { w, h: hh, dark, step: this.step, hide: this.hide, sizes: this.sizes, title: 'Stair, detail', sub: `${stairSummary(pl)}. ${S.level.name}${up ? ` to ${up}` : ', nothing above it yet'}`, floor: !!up, st }; }
  draw(force = false, pl = this.pl(), draft = false) {
    if (!pl) return; const w = this.page.clientWidth, tall = w < 820, hh = Math.max(660, this.page.clientHeight), dark = this.s.dark; if (!w) return; const key = [w, hh, dark, this.step, draft]; if (!force && this.shown === pl && this.drawn?.every((k, i) => k === key[i])) return; this.drawn = key; this.shown = pl; this.step = Math.min(this.step, pl.n);
    this.el.classList.toggle('night', dark); this.says.textContent = `Step ${this.step} of ${pl.n}`; const c = (this.c = this.cuts(pl, draft)); if (c.say) { this.view = null; return this.page.replaceChildren(h('p', { class: 'sd-none' }, `${c.say.replace(/\.?$/, '.')} Undo, or change it on its card.`)); }
    const f = this.page.contains(document.activeElement) ? document.activeElement.dataset?.p : null, t = this.page.scrollTop; this.view = pageOf(c, this.opts(w, tall ? 0 : hh, dark)); this.page.innerHTML = this.view.svg; for (const g of this.page.querySelectorAll('.key')) { g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', `Change: ${[...g.querySelectorAll('text')].slice(1).map((q) => q.textContent).join('. ')}`); if (f && kindOf(g.dataset.p) === kindOf(f)) g.focus({ preventScroll: true }); } this.page.scrollTop = t; if (this.part) this.hot(this.part);
  }
  // while a number is pulled: drawn once a frame, without the brackets until it is let go
  live(pl) { this.next = pl; if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; if (this.s.detail === this && this.fields.held && this.next) this.draw(true, this.next, true); }); }
  go(d) { this.step = this.pin = Math.max(1, Math.min(this.pl().n, this.pin + d)); this.draw(); if (this.part) this.edit(); }
  // ---- pointing ----
  place(e) { const g = e.target.closest?.('[data-view]'), box = this.page.firstElementChild?.getBoundingClientRect(); if (!g || !box || !this.view) return null; const x = e.clientX - box.left, m = g.dataset.mag && this.view.mags.find((q) => q.key === g.dataset.mag); return { long: !m && g.dataset.view === 'long', s: m ? m.sAt(x) : g.dataset.view === 'long' ? this.view.sAt(x) : this.view.sm }; }
  // the step meant: a tread or a riser is its own step, also where its nosing stands over the one below
  at(id, s) { return (/^(tread|riser):/.test(id || '') && +id.split(':')[1]) || this.c.stepAt(s); }
  over(e) {
    if (this.fields.held || !this.view) return; const q = e.target.closest?.('[data-p]'), id = q?.dataset.p, at = this.place(e); this.tell(id, e, at?.s); if (this.part || e.pointerType === 'touch') return; const i = at?.long ? this.at(id, at.s) : this.pin; if (i === this.step) return;      // the section across follows the step pointed at, and goes back to the one that was clicked
    clearTimeout(this.wait); this.wait = setTimeout(() => { if (this.part || this.s.detail !== this) return; this.step = i; this.draw(); if (id) this.hot(id); }, 40);
  }
  leave() { clearTimeout(this.wait); this.tip.hidden = true; if (!this.part) this.hot(null); if (this.step !== this.pin && !this.part) { this.step = this.pin; this.draw(); } }
  hot(id, kind = false) { for (const p of this.page.querySelectorAll('.hot')) p.classList.remove('hot'); if (!id) return; for (const p of this.page.querySelectorAll('[data-p]')) if (kind ? kindOf(p.dataset.p) === kindOf(id) : p.dataset.p === id) p.classList.add('hot'); }
  words(id, at) { const m = this.c.by.get(id); if (!m) return null; const v = volumeOf(this.c, id); return { t: m.name.replace(/^Waist/, 'Slab under the steps'), m: matName(m.mat), z: sizesOf(this.c, id, at), v: v >= 0.995 ? `${v.toFixed(1)} cu ft` : `${Math.max(1, Math.round(v * 1728))} cu in` }; }
  tell(id, e, at) {
    const w = id && this.words(id, at); if (!w) { this.tip.hidden = true; this.told = null; if (!this.part) this.hot(null); return; } const key = `${id}|${Math.round((at || 0) / 4)}|${this.step}`; if (key !== this.told || this.tip.hidden) { this.told = key; this.tip.replaceChildren(h('b', {}, w.t), h('div', {}, w.m), ...w.z.map(([k, v]) => h('div', {}, `${said(v)} `, h('span', {}, k))), h('div', {}, h('span', {}, w.v))); this.tip.hidden = false; if (!this.part) this.hot(id, !!e.target.closest('.key')); }
    const b = this.el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, W = this.tip.offsetWidth, H = this.tip.offsetHeight; this.tip.style.transform = `translate(${Math.round(x + 18 + W > b.width - 8 ? x - 18 - W : x + 18)}px, ${Math.round(Math.max(58, Math.min(b.height - H - 8, y + 16)))}px)`;
  }
  // ---- changing ----
  pick(e) { const q = e.target.closest?.('[data-p]'), at = this.place(e); if (at?.long) { this.step = this.pin = this.at(q?.dataset.p, at.s); this.draw(); } if (!q) return this.shut(); this.open(q.dataset.p, e.clientX, e.clientY); }
  open(id, x, y) { this.part = id; this.fields.group = null; this.tip.hidden = true; this.edit(true); this.hot(id); const b = this.el.getBoundingClientRect(), w = this.ed.offsetWidth, H = this.ed.offsetHeight, X = x - b.left, Y = y - b.top; this.ed.style.left = `${Math.max(12, X + 26 + w > b.width - 12 ? X - w - 26 : X + 26)}px`; this.ed.style.top = `${Math.max(62, Math.min(b.height - H - 14, Y - 60))}px`; }
  shut() { if (!this.part) return false; const back = this.ed.contains(document.activeElement); this.part = null; this.ed.hidden = true; this.hot(null); if (back) this.el.focus({ preventScroll: true }); return true; }
  // the groups of the card that this part is made by, and what only it has
  groups(id) {
    const S = this.api, st = S.state.stairs[this.id], B = st.build, card = this.s.card.read(), G = makeGroups(S, this.id, st, card?.key === this.id ? card.fields : []) || [], by = (t) => G.find((g) => g[0] === t), k = kindOf(id), x = id.split(':')[1]?.[0], N = { l: 'Left', r: 'Right' }[x], op = (build, label) => ({ t: 'setStair', id: this.id, set: { build }, label });
    const len = (l, v, min, max, to, label) => ({ l, v: fmtIn(v), f: (t) => { const i = inch(t); if (!Number.isFinite(i)) return S.toast('Type a size like 6, 1.5 or 3\'6'); if (i < min || i > max) return S.toast(`${l}: from ${fmtIn(min)} to ${fmtIn(max)}`); S.commit(op(to(i), `${label} ${fmtIn(i)}`)); }, pull: { v, step: 0.125, min, max, say: fmtIn, op: (i) => op(to(i), `${label} ${fmtIn(i)}`), try: (o) => { S.tryStair(o); return null; } } });
    const steps = by('Steps') || ['Steps', [len('Tread', 1.5, 0.5, 6, (v) => ({ ...B, finish: { mat: st.mat || 'wood', tread: v, riser: 0, nose: 1, round: 0.25 } }), 'Tread thickness')]], str = ['Strings', [len('Thickness', +B.string?.thick || 1.25, 0.25, 12, (v) => ({ ...B, string: { ...B.string, thick: v } }), 'Stringer thickness'), len('Depth', +B.string?.deep || 11.25, 6, 30, (v) => ({ ...B, string: { ...B.string, deep: v } }), 'Stringer depth'), len('Treads let in', +B.string?.house || 0.375, 0.125, 6, (v) => ({ ...B, string: { ...B.string, house: v } }), 'Treads let in')]];
    const w = B.side?.[x], g = w?.groove, more = g && ['Groove', [len('Width', g.w, 0.125, 2, (v) => ({ ...B, side: { ...B.side, [x]: { ...w, groove: { ...g, w: v } } } }), 'Groove width'), len('Depth', g.d ?? 0.5, 0.125, 3, (v) => ({ ...B, side: { ...B.side, [x]: { ...w, groove: { ...g, d: v } } } }), 'Groove depth'), len('From the inside', g.at ?? 0, 0, 24, (v) => ({ ...B, side: { ...B.side, [x]: { ...w, groove: { ...g, at: v } } } }), 'Groove from the inside')]];
    return ({ tread: [steps, by('Size')], riser: [steps, by('Size')], landtop: [steps, by('Size')], waist: [by('Body'), by('Size')], landing: [by('Body'), by('Size')], string: [str, by('Body')], trimmer: [by('Body')], side: [by(`${N} side`), more], groove: [more, by(`${N} side`)], lining: N ? [by(`${N} side`)] : [by('Body')], rail: [by(`${N} handrail`)], bracket: [by(`${N} handrail`)], post: [by(`${N} handrail`)], light: [by('Light'), by('Steps')], pole: [by('Size')] }[k] || []).filter((q) => q && q[1].length);
  }
  edit(first = false) {
    if (this.fields.held) return; const id = this.part, w = id && this.c?.by && this.words(id, this.view?.sm); if (!w) return this.shut(); const G = this.groups(id); if (first || (this.fields.group && !G.some((g) => g[0] === this.fields.group))) this.fields.group = G[0]?.[0] || ''; const f = this.ed.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null, t = this.ed.scrollTop;
    this.ed.replaceChildren(h('header', {}, h('h3', {}, w.t, h('small', {}, `${w.m}. ${w.z.slice(0, 2).map(([k, v]) => `${said(v)} ${k}`).join(', ')}`)), h('button', { class: 'b sm', html: icon('close', { size: 18 }), 'aria-label': 'Close its sizes', onclick: () => this.shut() })), G.length ? groupsOn(this.fields, G) : h('p', { class: 'quiet' }, 'It follows from the parts beside it.')); this.ed.hidden = false; this.ed.scrollTop = t; if (f) this.ed.querySelector(`[aria-label="${CSS_(f)}"]`)?.focus({ preventScroll: true });
  }
  // ---- keys: true when it was for this page ----
  key(e) {
    const k = e.key, mod = e.metaKey || e.ctrlKey, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); return true; }; if (k === 'Tab') { const L = [...this.el.querySelectorAll('button, input, select, .key')].filter((q) => q.getClientRects().length && !q.disabled), i = L.indexOf(document.activeElement); this.s.stage.classList.add('tabbed'); if (!L.length) return true; if (i < 0 || (e.shiftKey ? i === 0 : i === L.length - 1)) { stop(); L[e.shiftKey ? L.length - 1 : 0].focus(); } return true; }
    if (typing(e.target)) return this.el.contains(e.target); if (mod) return k.toLowerCase() === 'k' ? stop() : false; if (k === 'Escape') { stop(); this.shut() || this.close(); return true; } const d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[k]; if (d) { stop(); this.go(d); return true; } if (k === 'Home' || k === 'End') { stop(); this.go(k === 'Home' ? -999 : 999); return true; }
    const g = e.target.closest?.('.key'); if (g && (k === 'Enter' || k === ' ')) { stop(); const r = g.getBoundingClientRect(); this.open(g.dataset.p, r.left, r.top + 20); this.ed.querySelector('input, select, button')?.focus({ preventScroll: true }); return true; } e.stopImmediatePropagation(); return true;      // every other key is not the drawing's while this is over it
  }
  // the page for the browser's own Print: lines, not a picture, on one sheet
  sheet() { if (!this.view) return null; const w = 17, h = 11, el = document.createElement('div'); el.innerHTML = pageOf(this.c, this.opts(1500, 940, false)).svg; for (const k of ['width', 'height']) el.firstElementChild.setAttribute(k, '100%'); return { el, w, h, margin: 0.4 }; }
  // ---- saving: always on light paper, as large as it is shown, everything that is shown ----
  async save(as) {
    if (!this.view) return this.s.say(this.c?.say || 'There is nothing to save yet'); const v = pageOf(this.c, this.opts(this.view.w, this.page.clientWidth < 820 ? 0 : this.view.h, false)), give = (b) => { const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = `stroom-stair-detail.${as}`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, file = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${v.svg}`], { type: 'image/svg+xml' }); if (as === 'svg') return give(file);
    const u = URL.createObjectURL(file), i = new Image(); i.src = u; try { await i.decode(); const k = 3, cv = document.createElement('canvas'); cv.width = Math.round(v.w * k); cv.height = Math.round(v.h * k); cv.getContext('2d').drawImage(i, 0, 0, cv.width, cv.height); cv.toBlob((b) => (b ? give(b) : this.s.say('The picture could not be made. Save it as SVG')), 'image/png'); } catch (e) { this.s.say('The picture could not be made. Save it as SVG'); } finally { URL.revokeObjectURL(u); }
  }
}
const CSS_ = (t) => t.replace(/["\\]/g, '\\$&');
