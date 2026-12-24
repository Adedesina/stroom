// plantbook.js: every plant there is, by any name people use for it (2026-12-24). No page. The names are Kew's (docs/PLANTS.md); the facts are Stroom's own rows.
//   await find('japanese maple')  -> { list: [plant...], near: true if nothing had that name and these are the closest, more }
//   plant: { name: 'Acer palmatum', common: 'Japanese maple', line (plantfacts.js), h, w, most (feet), pace, use: [...], from: 'own' | 'genus' | 'family' | 'kind', of: whose facts they are, was: the old name that was asked for, fam, life, clime }
//   sizes(plant) -> [{ name: 'Young', h, w }...] only those it really has;   await wildOf(plant) -> 'Korea to Japan'
// A plant with no facts of its own takes those of its genus, else its family, made over by how Kew says it lives (a tree, a climber, an annual): so every one can be grown, and says from where.
import { FIELDS } from './plantfacts.js';

const DIR = new URL('./plants/', import.meta.url); let read = async (f) => { const r = await fetch(new URL(f, DIR)); if (!r.ok) throw Error(`${f}: ${r.status}`); return r.text(); };
export const setReader = (f) => { read = f; had.clear(); base = null; };      // for tests without a page
const had = new Map(), file = (f) => { if (!had.has(f)) had.set(f, read(f).catch((e) => { had.delete(f); throw e; })); return had.get(f); };
export const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘`´"“”]/g, "'").replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe');
const plain = (s) => fold(s).replace(/(^|\s)[×+]\s*/g, '$1').replace(/(^|\s)x\s+/g, '$1').replace(/['.,()]/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
const lines = (t) => t.split('\n').filter(Boolean), CLIME = { w: 'wet tropics', s: 'tropics with a dry season', u: 'subtropics', t: 'temperate', d: 'desert and dry scrub', a: 'mountains and the far north', m: 'tropical mountains' };

// words that say what a plant is like, for 'evergreen hedge', 'purple flowers', 'indoor', 'native north america'
const LAND = { na: 'north america american', eu: 'europe european', as: 'asia asian', af: 'africa african', au: 'australia australian new zealand', sa: 'south america american' }, LIKE = { T: 'tree', S: 'shrub bush', H: 'perennial flower herb', C: 'climber vine', U: 'succulent', W: 'water aquatic pond', B: 'bamboo grass' }, FORM = { spire: 'conifer evergreen christmas', pine: 'conifer', flame: 'conifer', cedar: 'conifer', featherpalm: 'palm', fanpalm: 'palm', clumppalm: 'palm', column: 'columnar narrow upright', weep: 'weeping', umbrella: 'flat', mat: 'ground cover groundcover', turf: 'lawn grass', fountain: 'grass ornamental', erect: 'grass ornamental', reed: 'grass', fern: 'fern', bulb: 'bulb', vine: 'climbing', trail: 'trailing hanging', cactus: 'cactus cacti', barrel: 'cactus cacti', pads: 'cactus cacti', candelabra: 'cactus', cushion: 'alpine ground cover', spray: 'orchid', sprawl: 'ground cover', multi: 'multi stem' };
const tagsOf = (f) => ` ${LIKE[SORT[f[2]]] || ''} ${FORM[f[2]] || ''} ${f[5] === 'E' ? 'evergreen' : f[5] === 'D' ? 'deciduous' : 'semi evergreen'} ${f[6]} leaves leaf foliage ${f[8] ? `${f[9]} flowers flower flowering blossom` : ''} ${f[7] ? `autumn fall ${f[7]}` : ''} ${f[16].replace(/native-(\w\w)/g, (_, k) => `native ${LAND[k]}`).replace(/z\d\S*/g, '')} ${+f[11] <= 3 ? 'low small' : +f[11] >= 50 ? 'tall large big' : ''} ${f[14] === 'fast' ? 'fast growing' : ''} `;

// ---------- what is loaded once: own rows, genera, families, ways to live ----------
let base = null;
export function open() { return (base ||= (async () => {
  const about = JSON.parse(await file('about.json')), [gen, fam, kin, ...own] = await Promise.all(['genera.txt', 'families.txt', 'kinds.txt', ...Array.from({ length: about.parts }, (_, i) => `own-${i}.txt`)].map(file)), B = { about, own: [], byName: new Map(), genus: new Map(), fam: new Map(), kind: new Map(), life: new Map(), said: new Map(), text: [], tags: [] };
  for (const l of lines(own.join('\n'))) { const f = l.split('|'); B.byName.set(plain(f[0]), B.own.length); B.own.push(f); B.text.push(` ${plain(f[0])} , ${f[1].split(',').map(plain).join(' , ')} `); B.tags.push(tagsOf(f)); }
  for (const l of lines(gen)) { const f = l.split('|'); B.genus.set(plain(f[0]), f[1] === '=' ? { name: f[0], old: true } : { name: f[0], fam: f[1], n: +f[2], row: f.length > 3 ? [f[0], ...f.slice(3)] : null }); }
  for (const [g, G] of B.genus) if (G.row) for (const n of G.row[1].split(',').map(plain)) if (n) (B.said.get(n) || B.said.set(n, []).get(n)).push(g);
  for (const l of lines(fam)) { const f = l.split('|'); B.fam.set(f[0], f); } for (const l of lines(kin)) if (l[0] === '=') { const f = l.slice(1).split('|'); B.kind.set(f[0], f); } else { const [c, d, k] = l.split('|'); B.life.set(c, { d, k }); }
  return B; })().catch((e) => { base = null; throw e; })); }
export const about = async () => (await open()).about;

// ---------- one plant ----------
const num = (x) => +x || 0, fromRow = (f, more) => ({ name: f[0], common: f[1].split(',')[0].trim(), names: f[1], line: FIELDS.map((_, i) => f[i < 9 ? i + 2 : 15] || '').join('|'), h: num(f[11]), w: num(f[12]), most: Math.max(num(f[13]), num(f[11])), pace: f[14], use: f[16] ? f[16].split(' ') : [], ...more });
const WOODY = new Set('tree,shrub or tree,shrub,subshrub,succulent tree,succulent shrub,bamboo,climbing shrub,liana,scrambling shrub'.split(','));
// what sort of body a form is, and which sorts a way to live can have
const SORT = {}; for (const [s, l] of Object.entries({ T: 'round oval spread vase column pyramid weep umbrella open spire pine flame cedar multi featherpalm fanpalm clumppalm treefern cycad banana yucca', S: 'mound bush arch upright sprawl cushion', H: 'clump leafy mat rosette petiole cane bulb spray fern fountain erect turf reed trail', C: 'vine', U: 'aloe cactus candelabra barrel pads pebbles', W: 'float under', B: 'bamboo' })) for (const f of l.split(' ')) SORT[f] = s;
const LIVES = { tree: 'TB', 'shrub or tree': 'TSUB', shrub: 'STUB', subshrub: 'SHUT', bamboo: 'B', 'climbing shrub': 'C', liana: 'C', climber: 'CH', 'scrambling shrub': 'SCT', 'succulent tree': 'TU', 'succulent shrub': 'SU', 'succulent subshrub': 'SUH', 'succulent perennial': 'UH', perennial: 'HSUWT', annual: 'HW', biennial: 'HU', epiphyte: 'HUSC', 'pseudobulbous epiphyte': 'H', 'tuberous geophyte': 'HCU', 'bulbous geophyte': 'H', 'rhizomatous geophyte': 'HTB', lithophyte: 'HUS', helophyte: 'HW', hydroperennial: 'WH', hydroannual: 'WH', hemiparasite: 'SHT', holoparasite: 'H', holomycotrophic: 'H' };
// the facts of a genus or a family, made over for one that lives another way: its body and its size are those of the way it lives, its leaf and its flower those of its kin
function madeOver(f, kind, B, clime) {
  const K = B.kind.get(kind), g = [...f]; if (K && !(LIVES[kind] || '').includes(SORT[f[2]] || 'H')) { for (const i of [2, 11, 12, 13, 14, 15]) g[i] = K[i]; if (SORT[K[2]] !== 'U' && f[3] === 'none' || SORT[K[2]] === 'W') { g[3] = K[3]; g[4] = K[4]; } else if (SORT[f[2]] === 'T' && ['frond', 'fanfrond'].includes(f[3])) { g[3] = K[3]; g[4] = K[4]; } else g[4] = String(Math.min(num(f[4]), num(K[11]) * 5)); if (kind === 'annual' || kind === 'biennial') g[5] = 'D'; }
  if (g[5] === 'D' && WOODY.has(kind) && (clime === 'w' || clime === 'm')) { g[5] = 'E'; g[7] = ''; } return g;
}
function made(name, B, { k = '--', c = '-', was = '' } = {}) {
  const i = B.byName.get(plain(name)), G = B.genus.get(plain(name.replace(/^([×+] )?(\S+).*$/, '$1$2'))), life = B.life.get(k), more = { fam: G?.fam || '', life: life?.d || '', clime: CLIME[c] || '', was, k, c }; if (i != null) return fromRow(B.own[i], { ...more, from: 'own', of: '' });
  const kind = life?.k || '', row = G?.row || (G && B.fam.get(G.fam)) || B.kind.get(kind) || B.kind.get('perennial'), from = G?.row ? 'genus' : G && B.fam.get(G.fam) ? 'family' : 'kind', f = madeOver(row, kind, B, c); f[0] = name; f[1] = ''; return { ...fromRow(f, { ...more, from, of: from === 'genus' ? G.name : from === 'family' ? G.fam : kind || 'perennial' }), common: '', kin: from === 'kind' ? '' : row[1].split(',')[0].trim(), use: [] };
}
// all that a file of names says of one genus: { sp: [{ e, k, c }], old: [[was, now]] }
const shardOf = (g) => { const s = fold(g).replace(/[^a-z]/g, '').slice(0, 2); return s.length === 2 ? s : `${s}_`; }, genera = new Map();
async function genusOf(name) {
  const f = shardOf(name), key = plain(name); if (!genera.has(f)) genera.set(f, file(`names/${f}.txt`).then((t) => { const M = new Map(); for (const part of `\n${t}`.split('\n=').slice(1)) { const [g, ...L] = part.split('\n'); M.set(plain(g), { g, L }); } return M; }, () => { genera.delete(f); return new Map(); }));
  const q = (await genera.get(f)).get(key); if (!q) return null; if (!q.sp) { q.sp = []; q.old = []; for (const l of q.L) if (l[0] === '>') q.old = l.slice(1).split(';').map((x) => { const i = x.indexOf('='), n = x.slice(i + 1); return [x.slice(0, i), /^([×+] )?[A-Z]/.test(n) ? n : `${q.g} ${n}`]; }); else if (l[0] === '+') q.infra = l.slice(1).split(';'); else if (l) for (const e of l.slice(3).split(';')) q.sp.push({ e, k: l.slice(0, 2), c: l[2] }); q.at = new Map(q.sp.map((s) => [plain(s.e), s])); }
  return q;
}
// a plant by its whole botanical name, new or old; null when there is none
export async function plant(name) {
  const B = await open(), n = String(name).trim().replace(/\s+/g, ' '), cv = n.match(/\s'([^']+)'$/)?.[0] || '', b = cv ? n.slice(0, -cv.length) : n, own = B.byName.get(plain(n)), P = plain(b).split(' '), Q = await genusOf(P[0]); if (!Q) return own != null ? made(n, B) : null; const rest = P.slice(1), e = rest.join(' ');
  if (own != null) { const s = Q.at.get(rest[0]) || {}; return made(B.own[own][0], B, s); } if (!rest.length) return null; let s = Q.at.get(e), was = ''; if (!s) { const o = Q.old.find(([x]) => plain(x) === e); if (o) { const p = await plant(o[1]); return p && { ...p, was: `${Q.g} ${o[0]}` }; } if (rest.length > 2 || cv) { s = Q.at.get(rest[0]); if (!s) return null; const p = made(`${Q.g} ${s.e}`, B, s), nm = cv ? `${p.name}${cv}` : Q.infra?.find((x) => plain(x) === e) ? `${Q.g} ${Q.infra.find((x) => plain(x) === e)}` : p.name; return { ...p, name: nm, from: p.from === 'own' && nm !== p.name ? 'species' : p.from, of: p.from === 'own' ? p.name : p.of }; } return null; } const p = made(`${Q.g} ${s.e}`, B, s, was); return cv ? { ...p, name: p.name + cv, from: p.from === 'own' ? 'species' : p.from, of: p.from === 'own' ? p.name : p.of } : p;
}

// ---------- looking for one ----------
const dist = (a, b, max) => { if (Math.abs(a.length - b.length) > max) return max + 1; let p = Array.from({ length: b.length + 1 }, (_, i) => i), pp = null; for (let i = 1; i <= a.length; i++) { const q = [i]; let low = i; for (let j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], pp[j - 2] + 1); low = Math.min(low, q[j]); } if (low > max) return max + 1; pp = p; p = q; } return p[b.length]; };
// how well a row answers: a whole name first; then 'red maple' for maple, before 'maple-leaf oak'; then a word that only begins so ('rosewood' for rose); then one with all the words in it
function score(t, q, W) { if (t.includes(` , ${q} ,`) || t.startsWith(` ${q} ,`)) return 100; if (t.endsWith(` , ${q} `)) return 98; const i = t.indexOf(` ${q}`); if (i === 0) return 85; const one = t.indexOf(' , ') + 2, first = t.slice(one, (t.indexOf(' , ', one + 1) + 1 || t.length)); if (i > 0) return first.endsWith(` ${q} `) || first.endsWith(` ${q}`) ? 88 : t.includes(` ${q} ,`) || t.endsWith(` ${q} `) ? 78 : t.includes(`, ${q} `) ? 74 : t.includes(` ${q} `) ? 70 : t.includes(`, ${q}`) ? 60 : 55; for (const w of W) if (!t.includes(` ${w}`)) return 0; return W.every((w) => t.includes(` ${w} `)) ? 52 : 45; }
let words = null;      // every word of every name, for a wrong letter
const nearWord = (w, B) => { if (!words) { words = new Map(); for (const t of B.text) for (const x of t.split(' ')) if (x.length > 3) words.set(x, (words.get(x) || 0) + 1); for (const [g, G] of B.genus) if (!words.has(g)) words.set(g, G.old ? 0.1 : 0.5); } if (words.has(w)) return w; const max = w.length < 5 ? 1 : w.length < 9 ? 2 : 3; let best = null, bd = max + 0.5; for (const [x, n] of words) { if (x[0] !== w[0] && w.length < 6) continue; const d = dist(w, x, max) - Math.min(0.4, n / 200) + (x[0] === w[0] ? 0 : 0.3); if (d < bd) { bd = d; best = x; } } return best; };
export async function find(text, { most = 60, near = false } = {}) {
  const B = await open(), q = plain(text), out = [], got = new Set(), put = (p, s) => { if (p && !got.has(p.name)) { got.add(p.name); out.push({ ...p, s }); } else if (p?.was) { const had = out.find((q) => q.name === p.name); had.was ||= p.was; had.s = Math.max(had.s, s); } }; if (q.length < 2) return { list: [], near: false }; const W = q.split(' ');
  let more0 = 0; const R = []; for (let i = 0; i < B.text.length; i++) { const s = score(B.text[i], q, W); if (s) R.push([s, i]); } const kin = new Set((B.said.get(q) || []).concat(B.said.get(q.replace(/e?s$/, '')) || [])); if (kin.size) for (const r of R) if (kin.has(plain(B.own[r[1]][0]).split(' ')[0])) r[0] += r[0] < 90 ? 10 : 0; const cv = (i) => (B.own[i][0].includes("'") ? 1 : 0); R.sort((a, b) => Math.round(b[0] / 5) - Math.round(a[0] / 5) || cv(a[1]) - cv(b[1]) || a[1] - b[1]); for (const [s, i] of R.slice(0, most)) put(fromRow(B.own[i], { from: 'own', of: '', fam: B.genus.get(plain(B.own[i][0].replace(/^([×+] )?(\S+).*$/, '$2')))?.fam || '' }), s);
  // no name has all of it: what it is like
  if (R.length < 12 && W.some((w) => w.length > 3)) { const T = []; for (let i = 0; i < B.tags.length; i++) if (W.every((w) => B.tags[i].includes(` ${w}`) || B.text[i].includes(` ${w}`))) T.push(i); T.sort((a, b) => cv(a) - cv(b) || a - b); for (const i of T.slice(0, most)) put(fromRow(B.own[i], { from: 'own', of: '' }), 42); more0 = Math.max(0, T.length - most); }
  // the names that botanists use: a genus that begins so, and in it the kinds that begin so
  const G = B.genus.get(W[0]), rest = W.slice(1).join(' '), gen = G ? [G] : W.length === 1 && q.length > 2 ? [...B.genus].filter(([g]) => g.startsWith(q)).slice(0, 12).map(([, x]) => x) : []; let more = more0;
  for (const g of gen) { const Q = await genusOf(g.name); if (!Q) continue; let S = rest ? Q.sp.filter((s) => plain(s.e).startsWith(rest) || plain(s.e).includes(` ${rest}`)) : Q.sp; const whole = rest && Q.at.get(rest); if (whole) put(made(`${Q.g} ${whole.e}`, B, whole), 99); more += Math.max(0, S.length - (gen.length > 1 ? 6 : most)); for (const s of S.slice(0, gen.length > 1 ? 6 : most)) put(made(`${Q.g} ${s.e}`, B, s), rest ? 72 : 40);
    const O = Q.old.filter(([e]) => (rest ? plain(e).startsWith(rest) : !Q.sp.length)).slice(0, 24); for (const [e, now] of O) { const p = await plant(now); if (p) put({ ...p, was: `${Q.g} ${e}` }, plain(e) === rest ? 97 : 60); }
    if (rest && /'/.test(fold(text)) || rest && !S.length && !O.length) { const p = await plant(tidy(text, Q.g)); if (p) put(p, 90); } }
  out.sort((a, b) => b.s - a.s || (a.from === 'own' ? 0 : 1) - (b.from === 'own' ? 0 : 1)); if (out.length || near) return { list: out.slice(0, most), near, more };
  // nothing by that name: a letter wrong, or a word too many. Never a dead end
  const fixed = W.map((w) => (w.length > 3 ? nearWord(w, B) || w : w)).join(' '); if (fixed !== q) { const r = await find(fixed, { most, near: true }); if (r.list.length) return { ...r, near: true, meant: fixed }; }
  const L = W.filter((w) => w.length > 2).map((w) => nearWord(w, B)).filter(Boolean), T = []; for (let i = 0; i < B.text.length; i++) { let s = 0; for (const w of L) if (B.text[i].includes(` ${w}`)) s += w.length; if (s) T.push([s, i]); } T.sort((a, b) => b[0] - a[0] || B.own[a[1]][0].length - B.own[b[1]][0].length); return { list: T.slice(0, 24).map(([, i]) => fromRow(B.own[i], { from: 'own', of: '' })), near: true };
}
const tidy = (t, g) => { const m = String(t).replace(/[’‘`´"“”]/g, "'").match(/^\s*(\S+)\s+([^']*?)\s*('.*')?\s*$/); return m ? `${g} ${m[2].toLowerCase()}${m[3] ? ` ${m[3]}` : ''}`.trim() : String(t); };
// what is grown most, a page at a time. sorts: letters of SORT, 'T' trees, 'S' shrubs ...
export async function browse(sorts, { from = 0, n = 60 } = {}) { const B = await open(), out = []; let k = 0; for (const f of B.own) { if (f[0].includes("'") || !sorts.includes(SORT[f[2]] || 'H')) continue; if (k++ < from) continue; out.push(fromRow(f, { from: 'own', of: '', fam: B.genus.get(plain(f[0]).split(' ')[0])?.fam || '' })); if (out.length >= n) break; } return out; }
// some names by chance, any of all there are
export async function sample(n, rnd = Math.random) { const B = await open(), L = [...B.genus.values()].filter((g) => !g.old), out = []; for (let i = 0; out.length < n && i < n * 6; i++) { const Q = await genusOf(L[Math.floor(rnd() * L.length)].name); if (Q?.sp.length) out.push(`${Q.g} ${Q.sp[Math.floor(rnd() * Q.sp.length)].e}`); } return out; }
// a plant that has no name here, or a name of your own: say how it lives and it is grown that way
export async function kinds(name = '') { const B = await open(); return [...B.kind.values()].map((f) => ({ ...fromRow([name || f[1].split(',')[0], ...f.slice(1)], { from: 'kind', of: f[0] }), kind: f[1].split(',')[0].trim() })); }
// how many plants there are to choose from
export const count = async () => { const a = await about(); return a.species + a.varieties; };

// ---------- its sizes ----------
// feet a year in its young years; the Arbor Day Foundation calls 12 in or less slow, 13 to 24 in medium, 25 in or more fast (recalled, to verify)
const YEAR = { slow: 0.8, medium: 1.5, fast: 2.6 }, neat = (x) => (x >= 12 ? Math.round(x) : x >= 3 ? Math.round(x * 2) / 2 : x >= 1 ? Math.round(x * 4) / 4 : Math.max(0.05, Math.round(x * 12) / 12));
const WOODFORM = new Set('TSB'.split('')), aged = (h0, h, most, pace) => { let t = 0, y = h0; while (y < h && t < 150) { y += YEAR[pace] * Math.max(0.12, 1 - (y / (most * 1.12)) ** 1.6); t++; } return t; };
// only sizes it really has: one that stays small has one. Medium is how it is usually grown; full grown is an old one in a good place
export function sizes(p) {
  const F = p.line.split('|')[0], h = p.h || 1, w = p.w || h, most = Math.max(h, p.most || h), at = (x) => neat(w * (x / h) ** (F === 'column' || F === 'flame' || F === 'spire' ? 1 : 0.92)), wood = WOODFORM.has(SORT[F]) || F === 'vine' || F === 'candelabra' || F === 'cactus', L = [], pace = p.pace || 'medium', y = neat(Math.max(Math.min(h * 0.34, 12), F === 'vine' ? 3 : h > 12 ? 5 : 0.8));
  if (wood && h >= 3.5 && y < h * 0.7) L.push({ id: 'young', name: 'Young', h: y, w: at(y) }); L.push({ id: 'usual', name: 'Medium', h: neat(h), w: neat(w) }); if (most >= h * 1.22) L.push({ id: 'full', name: 'Full grown', h: neat(most), w: at(most) }); if (L.length === 1) L[0].name = 'Full grown'; else if (L[L.length - 1].id === 'usual') L[L.length - 1].name = 'Full grown'; else if (L[0].id === 'usual') L[0].name = 'Usual';
  if (wood && p.pace && L.length > 1) for (const s of L) s.years = s.id === 'young' ? 0 : aged(y, s.h * 0.97, L[L.length - 1].h, pace); return L;
}
// where it grows wild, in Kew's words
export async function wildOf(p) { const b = p.name.replace(/ '.*$/, ''), g = plain(b).split(' ')[0], Q = await genusOf(g); if (!Q) return ''; const t = await file(`wild/${shardOf(Q.g)}.txt`).catch(() => ''), i = `\n${t}`.indexOf(`\n=${Q.g}\n`); if (i < 0) return ''; const L = t.slice(i + Q.g.length + 2).split('\n'), e = plain(b).split(' ').slice(1), n = Q.sp.findIndex((s) => plain(s.e) === e.join(' ')), m = n < 0 ? Q.sp.findIndex((s) => plain(s.e) === e[0]) : n; return m < 0 ? '' : L[m] || ''; }
