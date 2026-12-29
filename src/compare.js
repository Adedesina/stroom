// compare.js: what is different between two versions of a drawing, in plain sentences.
//
// Everything drawn is looked at, one by one, by its id: a version that says "the same" is the same. What is only different in how it is written down
// (the order of its fields, a value left out that says the usual thing) is no difference. Rooms, problems and totals are told by history.js, shapes by shapes.js.
import { wallT, wallHs } from './walls.js';
import { WALL_KINDS } from './spaces.js';
import { fmtIn } from './units.js';
import { CELL_IN } from './rules.js';
import { CATALOG } from './catalog.js';
import { nameOf as caseName } from './casework.js';
import { isLift } from './lifts.js';
import { isEsc } from './escalator.js';

const plain = (x) => (Array.isArray(x) ? x.map(plain) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter((k) => x[k] != null && x[k] !== false).sort().map((k) => [k, plain(x[k])])) : typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x);
const text = (x) => JSON.stringify(plain(x ?? null)), differ = (a, b, keys) => keys.some((k) => text(a[k]) !== text(b[k]));
const low = (s) => s[0].toLowerCase() + s.slice(1), many = (n, one, more) => (n === 1 ? `1 ${one}` : `${n} ${more || `${one}s`}`), len = (inches) => fmtIn(inches), wide = (cells) => fmtIn(cells * CELL_IN);
const from = (what, a, b, say) => (say(a) === say(b) ? null : `${what} ${say(a)} to ${say(b)}`);
const LEFT = { id: 1, lock: 1, hide: 1 };      // said by themselves, below

// each kind of thing: what one is called, and what changed on it, most telling first. [the fields it speaks for, the words]
const wallName = (w) => low(WALL_KINDS[w.kind || 'wall']?.name || 'Wall');
const opening = (o) => (o.into ? 'niche' : o.fill === 'solid' ? 'solid on a wall' : o.fill === 'none' ? (o.make?.cut ? 'patterned panel' : 'arch') : 'window');
const KINDS = {
  walls: { name: wallName, tell: (a, b, sa, sb) => [
    [['kind', 'glass'], (a.kind || 'wall') !== (b.kind || 'wall') && `now ${wallName(b)}`],
    [['thick'], from('thick', wallT(a) * CELL_IN, wallT(b) * CELL_IN, len)], [['height'], from('high', wallHs(sa, a), wallHs(sb, b), len)],
    [['made', 'bears', 'look'], differ(a, b, ['made', 'bears', 'look']) && 'made of something else or finished another way'],
    [['x1', 'y1', 'x2', 'y2', 'bulge', 'via', 'tan'], differ(a, b, ['x1', 'y1', 'x2', 'y2', 'bulge', 'via', 'tan']) && 'moved, longer, shorter or bent']] },
  doors: { name: (d) => (d.up ? 'garage door' : 'door'), tell: (a, b) => [
    [['width'], from('wide', a.width, b.width, wide)], [['head', 'up'], differ(a, b, ['head', 'up']) && 'of another height or kind'], [['wall', 's', 'at'], differ(a, b, ['wall', 's']) && 'moved'],
    [['swing', 'hinge'], differ(a, b, ['swing', 'hinge']) && 'opening the other way'], [['glass', 'look', 'make'], differ(a, b, ['glass', 'look', 'make']) && 'finished another way']] },
  wins: { name: opening, tell: (a, b) => [
    [['width'], from('wide', a.width, b.width, wide)], [['sill'], from('sill', a.sill ?? 30, b.sill ?? 30, len)], [['head'], from('head', a.head ?? 84, b.head ?? 84, len)], [['wall', 's'], differ(a, b, ['wall', 's']) && 'moved'],
    [['shape', 'fill', 'door', 'glaze'], differ(a, b, ['shape', 'fill', 'door', 'glaze']) && 'of another form']] },
  furn: { name: (f) => low(f.name || CATALOG[f.type]?.name || 'Piece of furniture'), more: (n) => n, tell: (a, b) => [
    [['x', 'y'], differ(a, b, ['x', 'y']) && 'moved'], [['rot', 'flip'], differ(a, b, ['rot', 'flip']) && 'turned'], [['w', 'd', 'h', 'type', 'sym', 'name'], differ(a, b, ['w', 'd', 'h', 'type', 'sym']) && 'of another size or kind']] },
  stairs: { name: (s) => (isEsc(s) ? 'escalator' : isLift(s) ? 'lift' : 'stair'), tell: (a, b) => [[['width'], from('wide', a.width, b.width, len)], [['x', 'y', 'a'], differ(a, b, ['x', 'y', 'a']) && 'moved or turned']] },
  cases: { name: (c) => low(caseName(c)), more: (n) => n, tell: () => [] },
  roofs: { name: () => 'pitched roof', tell: (a, b) => [[['x', 'y', 'w', 'd'], differ(a, b, ['x', 'y', 'w', 'd']) && 'moved or of another size']] },
  columns: { name: () => 'column', tell: () => [] }, beams: { name: (b) => (b.role === 'joist' ? 'row of joists' : b.role || 'beam'), more: (n) => (n === 'row of joists' ? 'rows of joists' : /s$/.test(n) ? n : `${n}s`), tell: () => [] },
  rows: { name: () => 'row of openings', more: () => 'rows of openings', tell: () => [] },
};

// one by one, by its id: [{ k: the kind, id, name, words: what changed on it, p: as it was, q: as it is }] (changes.js puts them on the plan)
export function partsOf(sa, sb) {
  const out = []; for (const [k, K] of [...Object.entries(KINDS), ['shapes', { name: (s) => (s.ground ? low(s.name || s.ground.is || 'ground') : low(s.name || s.as || 'shape')), tell: () => [] }]]) {
    const a = sa[k] || {}, b = sb[k] || {}; for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const p = a[id], q = b[id]; if (p && q && text(p) === text(q)) continue; const L = p && q ? K.tell(p, q, sa, sb).filter(([, w]) => w) : []; const told = new Set(L.flatMap(([f]) => f)), words = L.map(([, w]) => w);
      if (p && q) { if (differ(p, q, ['lock']) && !differ({ ...p, lock: 0 }, { ...q, lock: 0 }, [...new Set([...Object.keys(p), ...Object.keys(q)])])) continue; if (differ(p, q, ['hide'])) words.push(q.hide ? 'hidden' : 'shown again'); if (!words.length && [...new Set([...Object.keys(p), ...Object.keys(q)])].some((f) => !told.has(f) && !LEFT[f] && text(p[f]) !== text(q[f]))) words.push('changed'); if (!words.length) continue; }
      out.push({ k, id, name: K.name(q || p), words, p, q }); } }
  return out;
}

export function partSentences(sa, sb, here = false) {
  if (!sa || !sb) return [];
  const out = [], seen = new Map(), put = (k, name, words) => { const key = `${k}|${name}|${words}`; if (!seen.has(key)) seen.set(key, { k, name, words, n: 0 }); seen.get(key).n++; };
  for (const [k, K] of Object.entries(KINDS)) {
    const a = sa[k] || {}, b = sb[k] || {};
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const p = a[id], q = b[id]; if (!p) { put(k, K.name(q), '+'); continue; } if (!q) { put(k, K.name(p), '-'); continue; } if (text(p) === text(q)) continue;
      const L = K.tell(p, q, sa, sb).filter(([, w]) => w), told = new Set(L.flatMap(([f]) => f)); for (const [, w] of L) put(k, K.name(p), w);
      if (differ(p, q, ['lock'])) put(k, K.name(p), q.lock ? 'locked' : 'unlocked'); if (differ(p, q, ['hide'])) put(k, K.name(p), q.hide ? 'hidden' : 'shown again');
      const rest = [...new Set([...Object.keys(p), ...Object.keys(q)])].filter((f) => !told.has(f) && !LEFT[f] && text(p[f]) !== text(q[f])); if (rest.length) put(k, K.name(p), L.length ? 'changed in other ways too' : 'changed');
    }
  }
  for (const { k, name, words, n } of seen.values()) { const more = KINDS[k].more?.(name), it = n === 1 && /s$/.test(name) && more === name ? name : many(n, name, more), at = here ? ' in this version' : ''; out.push(words === '+' ? `New${at}: ${it}.` : words === '-' ? `Gone${at}: ${it}.` : `${it}: ${words}.`); }
  if (text(sa.rooms || {}) !== text(sb.rooms || {})) out.push('Names or uses given to rooms.');
  if (text(sa.site || {}) !== text(sb.site || {})) out.push('North, place or season.');
  if (text(sa.groups || {}) !== text(sb.groups || {})) out.push('What is grouped together.');
  return out;
}
// Is there anything at all, told above or not?
// overH and ups are not drawn here: they are what the levels above tell this one (app.js, levelState)
const own = ({ overH, ups, ...s }) => s;
export const isSame = (sa, sb) => text(own(sa)) === text(own(sb));
