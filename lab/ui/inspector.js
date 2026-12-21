// inspector.js: the properties of what is selected, and only those. A size can be typed, or pulled: press its name and drag sideways.
import { h } from './dom.js';
import { icon } from '../icons/icons.js';
import { pieceOf } from '../scene/assets.js';
import { parseLength, fmtIn } from '../../src/units.js';
export function field(name, value, set, { unit = 'len', step = 1 } = {}) {
  const text = (v) => (unit === 'deg' ? `${Math.round(v)}°` : unit === 'n' ? `${v}` : fmtIn(v)), i = h('input', { class: 'fi', value: text(value), 'aria-label': name, readonly: !set, spellcheck: 'false' }), l = h('span', { class: `fl${set ? ' pull' : ''}`, 'data-tip': set ? 'Drag sideways to change' : null }, name); let was = value;
  const take = () => { const v = unit === 'len' ? parseLength(i.value)?.inches : parseFloat(i.value), ok = Number.isFinite(v) && (Math.abs(v - was) < 1e-6 || set(v) !== false); i.toggleAttribute('aria-invalid', !ok); if (!ok) i.setAttribute('aria-invalid', 'true'); else was = v; return ok; };
  i.addEventListener('keydown', (e) => { e.stopPropagation(); if (!set) return; if (e.key === 'Enter') { if (take()) i.select(); } else if (e.key === 'Escape') { i.value = text(was); i.removeAttribute('aria-invalid'); i.blur(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const v = was + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 12 : 1); if (set(v) !== false) { was = v; i.value = text(v); } } }); i.addEventListener('focus', () => i.select()); i.addEventListener('blur', () => { if (set && i.value !== text(was) && !take()) { i.value = text(was); i.removeAttribute('aria-invalid'); } });
  if (set) l.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const x = e.clientX, v0 = was; l.setPointerCapture(e.pointerId); const mv = (m) => { i.value = text(v0 + Math.round((m.clientX - x) / 3) * step); }, up = (u) => { l.removeEventListener('pointermove', mv); const v = v0 + Math.round((u.clientX - x) / 3) * step; if (v !== v0 && set(v) !== false) was = v; i.value = text(was); }; l.addEventListener('pointermove', mv); l.addEventListener('pointerup', up, { once: true }); });
  return h('label', { class: 'f' }, l, i);
}
const act = (n, tip, key, f) => h('button', { class: 'b', html: icon(n, { size: 22 }), 'data-tip': tip, 'data-key': key, 'aria-label': tip, onclick: f });
// what to do with the selection, as icons
export function actions(ed) { const S = ed.sel, row = []; if (S?.kind === 'piece') row.push(act('rotate', 'Turn a quarter', 'R', () => ed.act('rotate')), act('mirror', 'Mirror', 'F', () => ed.act('mirror')), act('copy', 'Duplicate', '⌘D', () => ed.act('duplicate'))); row.push(act('trash', 'Delete', '⌫', () => ed.act('delete'))); return h('div', { class: 'acts', role: 'group', 'aria-label': 'Actions' }, ...row); }
// fills el for the selection; false when there is nothing to show
export function inspect(ed, el, { compact = false } = {}) {
  const G = ed.ghost, I = G ? { kind: 'piece', title: pieceOf(G.asset).name, p: G, placing: true } : ed.info(); if (!I) return false; const F = [], head = h('h3', {}, I.title), size = (k) => (v) => { if (v < 4 || v > 600) return false; if (I.placing) { G[k] = v; ed.paint(); } else ed.set(I.p.id, { [k]: v }); };
  if (I.kind === 'piece') F.push(field('Width', I.p.w, size('w')), field('Depth', I.p.d, size('d')), field('Angle', (((I.p.ang * 180) / Math.PI) % 360 + 360) % 360, (v) => { const a = (v * Math.PI) / 180; if (I.placing) { G.ang = a; ed.paint(); } else ed.set(I.p.id, { ang: a }); }, { unit: 'deg', step: 5 }));
  if (I.kind === 'wall') F.push(field('Length', I.length, I.curved ? null : (v) => ed.length(v)), I.R ? field('Radius', I.R, (v) => ed.radius(v)) : null, field('Thickness', I.thick, (v) => ed.thick(v), { step: 0.5 }), field('Height', I.height, null));
  if (I.kind === 'door') F.push(field('Width', I.width, null)); el.replaceChildren(...[...el.children].filter((c) => c.matches('.gl-bg, .gl-rim')), h('div', { class: 'ins' }, head, h('div', { class: 'fs' }, ...F), I.placing ? h('p', { class: 'quiet hint' }, 'Click to place. R turns, Shift places more, Esc puts it back') : compact ? null : actions(ed))); return true;
}
