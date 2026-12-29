// typed.js: a size typed for what is picked (2026-12-25). Pick a wall, type 12: its new length stands beside it and the wall is already that long. Enter keeps it, Esc puts it back, Tab goes to the
// next size. The sizes are those of the card, and the edit is the card's own, tried without being made (app.js, dry): so whatever has a size on its card can be typed for, one thing or many.
import { h } from './dom.js';
import { fmtIn, parseLength } from '../units.js';
const FEET = /^(Length|Outside|Side \d+)$/, START = /^[1-9.]$/, KEYS = /^[0-9.'"\-\/a-z ]$/i, WAIT = 110, VIEW = 450, GO = { 1: 'plan', 2: 'elev', 3: 'axon' }, SEE = { plan: 'the plan', elev: 'square on', axon: '3D' };      // 0 stays "fit the view": hardly a size begins with it
export class Typed {
  constructor(s) {
    this.s = s; this.t = null; this.i = 0; this.el = h('div', { class: 'typed', role: 'status', hidden: true }); s.stage.append(this.el);
    addEventListener('pointerdown', (e) => { if (this.on && !this.el.contains(e.target)) this.end(!this.lone); }, true);      // a click elsewhere keeps what is seen, as it does in a field of the card
  }
  get on() { return this.t !== null; }
  fields() { return (this.s.card.read()?.fields || []).filter((f) => !f.off && f.l !== 'Name'); }
  // what was typed, as the card's field takes it. A bare number is feet for a length, as when a wall is drawn, and inches for the rest
  said(f) { const t = this.t.trim(); return f.len && FEET.test(f.l) && /^\d*\.?\d+$/.test(t) ? `${t}'` : t; }
  key(e) {
    const k = e.key, S = this.s.api; if (e.metaKey || e.ctrlKey || e.altKey) { if (this.on && k !== 'Meta' && k !== 'Control' && k !== 'Alt') this.end(false); return false; }
    if (!this.on) { if (!START.test(k) || !S.ui.selSet.size || S.busy() || S.typed()) return false; const L = this.fields(); if (!L.length) return false; this.L = L; this.i = 0; this.t = ''; this.sure = false; S.sizing(true); }
    if (k === 'Enter') { this.end(true); return true; } if (k === 'Escape') { this.end(false); return true; }
    if (k === 'Tab') { if (this.t && !this.keep()) return true; const L = this.fields(); if (!L.length) { this.end(false); return true; } this.L = L; this.i = (this.i + (e.shiftKey ? L.length - 1 : 1)) % L.length; this.t = ''; this.show(); return true; }
    if (k === 'Backspace') { this.t = this.t.slice(0, -1); this.soon(); return true; } if (k.length === 1 && KEYS.test(k)) { this.t += k; this.soon(); return true; }
    if (k === 'Shift') return true; this.end(false); return false;
  }
  // 1, 2 and 3 are also the keys of the views. Such a number alone, for a view that is not the one on now, waits a moment: another key or Enter makes it a size, and if none comes the view changes and
  // nothing in the drawing does. A click meanwhile drops it: a view key is never kept as a size
  get lone() { const m = GO[this.t]; return !this.i && m && (this.s.squared || m !== this.s.mode) && !this.sure ? m : null; }
  // tried a moment after the last key, so that 12 does not pass through a wall 1 ft long
  soon() { this.show(); clearTimeout(this.late); const m = this.lone; if (m) { this.back(); this.no = null; this.late = setTimeout(() => { if (this.on && this.lone === m) { this.end(false); this.s.go(m); } }, VIEW); return; } this.sure = true; this.late = setTimeout(() => this.on && this.look(), WAIT); }
  tried() { const f = this.L[this.i]; if (!f || !this.t.trim()) return {}; const r = this.s.api.dry(() => f.f(this.said(f))); return r.op ? r : { no: r.say || 'That is how it is now' }; }
  look() {
    const S = this.s.api, r = this.tried(); this.no = r.no || null;
    if (r.op) { const q = S.dry(() => { const x = S.ui.in3d ? { error: S.tryOp(r.op) } : S.previewOp(r.op); if (x?.error) S.toast(x.error); }); if (q.say) this.no = q.say; }
    if (this.no || !r.op) this.back(); this.show();
  }
  back() { const S = this.s.api; if (S.ui.in3d) S.drop3(); else S.drop(); }
  keep() { clearTimeout(this.late); const r = this.tried(), S = this.s.api; this.back(); if (!r.op) { this.no = r.no || null; if (r.no) S.toast(r.no); this.show(); return !r.no; } const ok = S.commit(r.op); if (ok !== false && r.say) S.toast(r.say); this.s.card.sig = null; this.s.card.show(); return ok !== false; }
  end(keep) { if (!this.on) return; clearTimeout(this.late); if (keep && this.t.trim()) this.keep(); else this.back(); this.t = this.no = null; this.el.hidden = true; this.s.api.sizing(false); this.s.sync(); }
  show() {
    const f = this.L[this.i]; if (!f) return; const t = this.t, n = this.s.api.ids().length, inch = f.len && !FEET.test(f.l) && /^\d*\.?\d+$/.test(t.trim()), v = t && f.len ? (inch ? parseFloat(t) : parseLength(this.said(f))?.inches ?? null) : null;
    this.el.replaceChildren(...[h('b', {}, n > 1 ? `${f.l}, all ${n}` : f.l), h('span', { class: t ? 'ty' : 'ty old' }, t || f.v), h('i', { class: 'caret' }), this.no ? h('span', { class: 'no' }, this.no) : v != null ? h('span', { class: 'quiet' }, inch ? `${t.trim()} in${v >= 12 ? `, ${fmtIn(v)}` : ''}` : fmtIn(v)) : null, !t ? h('span', { class: 'quiet' }, 'type, or Tab for the next') : this.lone ? h('span', { class: 'quiet' }, `or ${SEE[this.lone]}`) : null].filter(Boolean));
    this.el.hidden = false; this.place();
  }
  // beside the thing: over a wall that lies, to the right of one that stands, clear of the card and of the edge of the window
  place() {
    if (!this.on || this.el.hidden) return; const S = this.s.api, w = this.el.offsetWidth, ht = this.el.offsetHeight, W = innerWidth, H = innerHeight, b = S.spotOf(); let L;
    if (!b) L = [[W / 2 - w / 2, 84]]; else { const x = b.x + b.w / 2, y = b.y + b.h / 2, g = 22, up = [x - w / 2, b.y - ht - g], dn = [x - w / 2, b.y + b.h + g], r = [b.x + b.w + g, y - ht / 2], l = [b.x - w - g, y - ht / 2]; L = b.w >= b.h ? [up, dn, r, l] : [r, l, up, dn]; L = L.map(([a, c]) => [Math.max(8, Math.min(W - w - 8, a)), Math.max(8, Math.min(H - ht - 8, c))]); }
    const P = this.s.standing(true), hit = ([x, y]) => P.reduce((a, p) => a + Math.max(0, Math.min(x + w, p.x + p.w) - Math.max(x, p.x)) * Math.max(0, Math.min(y + ht, p.y + p.h) - Math.max(y, p.y)), 0); let best = L[0], c = Infinity; for (const q of L) { const n = hit(q); if (n < c) { c = n; best = q; } }
    this.el.style.transform = `translate(${Math.round(best[0])}px, ${Math.round(best[1])}px)`;
  }
}
