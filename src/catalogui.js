// The furniture panel (2026-12-20). Compact by default: a search box, your favourites and last pieces as small pictures, and the plain
// list. "All pieces" opens the full catalogue beside it, with a picture, size and star for each. Picking one never places it: it hands the
// piece to the plan (arm), where it follows the pointer until you click. Pictures are drawn when they are first shown.
import { ASSETS, ROOMS, KINDS, assetOf, pieceOf, search, shelf, star } from './assets.js';
import { CATALOG, place } from './catalog.js';
import { drawThumb } from './render.js';

const $ = (id) => document.getElementById(id), esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const size = (a) => `${a.w}×${a.d} in`, CARD = [132, 96], CHIP = [40, 34];
export const thumbPiece = (id) => place({ id: 'thumb', x: 0, y: 0, rot: 0, ...pieceOf(id) });

export function catalogPanel(arm) {
  const f = { q: '', room: '', kind: '', fav: false };
  const see = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { see.unobserve(e.target); picture(e.target); } }, { rootMargin: '120px' });
  const picture = (c) => { const [w, h] = c.dataset.k === 'card' ? CARD : CHIP; c.dataset.s = drawThumb(c, thumbPiece(c.dataset.of), w, h).toFixed(4); };
  const canvas = (a, k) => `<canvas data-of="${a.id}" data-k="${k}" width="1" height="1" aria-hidden="true"></canvas>`;
  const wire = (box) => {
    box.querySelectorAll('canvas[data-of]').forEach((c) => see.observe(c));
    box.querySelectorAll('[data-asset]').forEach((b) => { b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); arm(b.dataset.asset, e); }); b.addEventListener('click', (e) => { if (!e.detail) arm(b.dataset.asset); }); });      // a click without a pointer: Enter or Space on the button
    box.querySelectorAll('[data-star]').forEach((b) => { b.onclick = () => { star(b.dataset.star); paint(); const again = box.querySelector(`[data-star="${b.dataset.star}"]`); again?.focus(); }; });
  };
  const row = (a) => `<button class="ti-btn" ${a.own ? `data-type="${a.id}" ` : ''}data-asset="${a.id}" title="Click, then click on the plan. Or drag it there.">${esc(a.name)}<span>${size(a)}</span></button>`;
  const chips = (title, ids) => (ids.length ? `<div class="tg">${title}</div><div class="chips">${ids.map(assetOf).map((a) => `<button class="chip" data-asset="${a.id}" title="${esc(a.name)} · ${size(a)}" aria-label="${esc(a.name)}">${canvas(a, 'chip')}</button>`).join('')}</div>` : '');
  function paint() {
    const open = !$('cat').hidden, found = f.q && !open ? search(f.q) : null;
    $('shelf').innerHTML = found ? '' : chips('Favorites', shelf.fav) + chips('Recent', shelf.recent); wire($('shelf'));
    if (found) $('tray').innerHTML = found.length ? `<div class="tg">${found.length} found</div>` + found.map(row).join('') : '<p class="muted none">Nothing by that name. "Your own piece" takes any size and name.</p>';
    else { const g = {}; for (const id of Object.keys(CATALOG)) (g[CATALOG[id].group] ||= []).push(assetOf(id)); $('tray').innerHTML = Object.entries(g).map(([k, L]) => `<div class="tg">${k}</div>` + L.map(row).join('')).join(''); }
    wire($('tray')); if (open) cards();
  }
  function cards() {
    const L = search(f.q, { room: f.room, kind: f.kind, fav: f.fav ? shelf.fav : null });
    $('catN').textContent = L.length === ASSETS.length ? `${L.length} pieces` : `${L.length} of ${ASSETS.length}`;
    $('catFav').classList.toggle('on', f.fav); $('catFav').setAttribute('aria-pressed', f.fav);
    $('catGrid').innerHTML = L.map((a) => { const on = shelf.fav.includes(a.id); return `<div class="card"><button class="pick" data-asset="${a.id}" title="${esc(a.note || 'Click, then click on the plan. Or drag it there.')}">${canvas(a, 'card')}<b>${esc(a.name)}</b><span>${size(a)}</span></button><button class="star${on ? ' on' : ''}" data-star="${a.id}" aria-pressed="${on}" aria-label="Favorite: ${esc(a.name)}" title="${on ? 'Take out of your favorites' : 'Keep in your favorites'}">${on ? '★' : '☆'}</button></div>`; }).join('')
      || '<p class="muted none">Nothing fits that search and these filters.</p>';
    wire($('catGrid'));
  }
  const show = (on) => { $('cat').hidden = !on; $('catOpen').setAttribute('aria-expanded', on); $('catOpen').textContent = on ? 'Fewer' : `All ${ASSETS.length}`; paint(); };
  const opts = (first, L) => `<option value="">${first}</option>` + L.map((x) => `<option>${x}</option>`).join('');
  $('catRoom').innerHTML = opts('Any room', ROOMS); $('catKind').innerHTML = opts('Any type', KINDS);
  $('catRoom').onchange = (e) => { f.room = e.target.value; cards(); }; $('catKind').onchange = (e) => { f.kind = e.target.value; cards(); };
  $('catFav').onclick = () => { f.fav = !f.fav; cards(); }; $('catX').onclick = () => show(false); $('catOpen').onclick = () => show($('cat').hidden);
  $('catQ').oninput = (e) => { f.q = e.target.value; paint(); };
  $('catQ').onkeydown = (e) => {
    if (e.key === 'Escape') { if (f.q) { f.q = e.target.value = ''; paint(); } else { e.target.blur(); show(false); } }
    if (e.key === 'Enter') { const a = f.q && search(f.q, $('cat').hidden ? {} : { room: f.room, kind: f.kind, fav: f.fav ? shelf.fav : null })[0]; if (a) arm(a.id); }
    e.stopPropagation();
  };
  show(false);
  return { paint, show, get open() { return !$('cat').hidden; } };
}
