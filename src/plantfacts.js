// plantfacts.js: what is known of a plant, as one line of words, and what that means on a day of the year (2026-12-24). No page, no geometry.
//   form|leaf|leaf in|keeps|green|fall|flower|colour|bloom|bark     e.g. oak: spread|oak|6|D|green|purple|catkin|green|5|pale
// The line is kept in the drawing with the piece, so a drawing opens the same however the library grows. plantbook.js finds the line, plantgrow.js grows it.
export const FIELDS = ['form', 'leaf', 'lin', 'keeps', 'green', 'fall', 'flower', 'colour', 'bloom', 'bark'];
const had = new Map();
export function facts(line) { let F = had.get(line); if (!F) { const a = String(line || '').split('|'); F = Object.fromEntries(FIELDS.map((k, i) => [k, a[i] || ''])); F.form ||= 'bush'; F.leaf ||= 'oval'; F.lin = +F.lin || 3; F.keeps ||= 'D'; F.green ||= 'green'; if (F.leaf === 'blade' && /^(plume|panicle|spike)$/.test(F.flower) && (/^(gold|yellow)$/.test(F.colour) || F.colour === 'brown' && F.flower !== 'spike')) F.colour = 'straw'; F.line = line; if (had.size > 3000) had.clear(); had.set(line, F); } return F; }
export const lineOf = (F) => FIELDS.map((k) => F[k] ?? '').join('|');

// ---------- colours: the shade side of a leaf and the light side ----------
export const GREENS = { green: [0x3c6429, 0x7c9f48], dark: [0x27472a, 0x587f42], light: [0x66903a, 0xa8c463], grey: [0x6c7d62, 0xa7b698], blue: [0x47696c, 0x8caea9], lime: [0x8aa92c, 0xc8d85a], gold: [0xb39a2c, 0xe5d25f], purple: [0x431f31, 0x7b3d56], red: [0x7a2525, 0xb4473a], bronze: [0x57452a, 0x8f713e], silver: [0x93a197, 0xced7cb], variegated: [0x5b8548, 0xe6ead0], striped: [0x5b8538, 0xdad56c], pink: [0xa9627a, 0xe6aab5] };
export const FALLS = { yellow: [0xc4941c, 0xecc84a], gold: [0xb27a1b, 0xe0ae3f], orange: [0xb35318, 0xe58d38], red: [0x992317, 0xd4482c], crimson: [0x751524, 0xb7283a], purple: [0x562241, 0x8b3f65], bronze: [0x744623, 0xb07c44], brown: [0x694a2d, 0xa07a50], mixed: [0xb0451d, 0xe8b73c] };
export const PETALS = { white: [0xdad7cc, 0xffffff], cream: [0xe6dcb8, 0xfaf4df], yellow: [0xe0b325, 0xf8dc52], gold: [0xd4931a, 0xf4bd3e], orange: [0xd4661a, 0xf49a42], apricot: [0xe0975f, 0xf8c79c], red: [0xa81c1c, 0xdc3a30], crimson: [0x86132a, 0xbc2a44], pink: [0xd98aa3, 0xf6c5d2], rose: [0xc4486f, 0xe9839f], magenta: [0xa52270, 0xda559f], purple: [0x5f2f82, 0x9763b8], lavender: [0x8d7cb8, 0xc3b5de], blue: [0x3a5da8, 0x7f9fda], violet: [0x4a3593, 0x8069c4], green: [0x829a48, 0xbccb82], brown: [0x6e4a2c, 0xa5805a], black: [0x241a20, 0x4c3a44], silver: [0xc4bfae, 0xebe7da], straw: [0xb3995f, 0xdfcb98], mixed: [0xd34a5a, 0xf3b64a] };
export const BARKS = { brown: 0x68523f, grey: 0x7c756b, dark: 0x4a3f36, pale: 0xafa593, white: 0xdcd8cd, red: 0x8a4d37, green: 0x6d8848, peeling: 0xa49680, yellow: 0xa9985e }, STEM = 0x748f4e;
const MIDDLE = { yellow: 0x7a4a22, gold: 0x6b3f20, orange: 0x6b3a1c, daisy: 0xe2b42e };
export const barkOf = (F, wood) => BARKS[F.bark] ?? (wood ? BARKS.brown : F.green === 'purple' || F.green === 'red' ? 0x6d3b46 : STEM);
export const middleOf = (F) => (F.flower === 'daisy' || F.flower === 'star' || F.flower === 'lily' ? MIDDLE[F.colour] ?? 0xe2b42e : 0xe6c45a);

// ---------- a day of the year ----------
// bloom: months of the north, '4-5', '11-2'. south of the equator half a year later
export function inBloom(F, month) { if (!F.flower || !F.bloom) return false; const [a, b = a] = F.bloom.split('-').map(Number); return a <= b ? month >= a && month <= b : month >= a || month <= b; }
export const SEASONS = { spring: 4, summer: 7, autumn: 10, winter: 1 };
// what it wears in a month: { leaf: how much of its leaves (0 to 1), tint: [shade, light], flowers: is it in bloom, gone: it has died back to the ground }
//   month null: at its best, in leaf and in flower: how a plant is shown until somebody picks a season
const HERB = new Set('clump leafy mat rosette petiole cane bulb float fern reed under'.split(' ')), GRASS = new Set(['fountain', 'erect', 'reed']);
const mix = (a, b, t) => [16, 8, 0].reduce((s, k) => s | (Math.round(((a >> k) & 255) + (((b >> k) & 255) - ((a >> k) & 255)) * t) << k), 0), both = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
// a tree that flowers before its leaves are out: a cherry, a magnolia, a redbud
const TREE = new Set('round oval spread vase column pyramid weep umbrella multi open upright arch bush'.split(' ')), MODEST = new Set(['maple', 'lacemaple', 'oak', 'pinoak']), modest = (F) => F.flower === 'catkin' || F.colour === 'green' && F.form !== 'rosette' || MODEST.has(F.leaf) && TREE.has(F.form), showy = (F) => TREE.has(F.form) && !modest(F) && F.keeps === 'D' && !!F.flower && +F.bloom.split('-')[0] >= 2 && +F.bloom.split('-')[0] <= 4;
export function dress(F, month = null) {
  const G = GREENS[F.green] || GREENS.green, fresh = both(G, [0x86a83c, 0xc4d870], 0.45); if (month == null) return showy(F) ? { leaf: 0.3, tint: fresh, flowers: true, gone: false } : { leaf: 1, tint: G, flowers: !!F.flower && !modest(F), gone: false };
  const flowers = inBloom(F, month); if (F.keeps === 'E') return { leaf: 1, tint: month === 4 || month === 5 ? both(G, fresh, 0.4) : G, flowers, gone: false };
  const herb = HERB.has(F.form), grass = GRASS.has(F.form), fall = FALLS[F.fall], straw = [0xa58a55, 0xdcc894];
  if (month >= 5 && month <= 9) return { leaf: 1, tint: month === 5 ? both(G, fresh, 0.5) : G, flowers, gone: false };
  if (month === 4) return { leaf: herb || grass ? 0.8 : 0.55, tint: fresh, flowers, gone: false };
  if (month === 10) return { leaf: 0.92, tint: fall ? both(G, fall, 0.92) : both(G, straw, grass ? 0.6 : 0.35), flowers: flowers || grass && !!F.flower, gone: false };
  if (month === 11) return { leaf: herb ? 0.5 : grass ? 1 : F.keeps === 'S' ? 0.8 : 0.3, tint: fall ? fall : both(G, straw, 0.75), flowers: flowers || grass && !!F.flower, gone: false };
  if (grass) return month === 3 ? { leaf: 0.3, tint: straw, flowers: false, gone: false } : { leaf: 1, tint: straw, flowers: !!F.flower, gone: false };      // left standing over the winter, cut in March
  if (F.keeps === 'S') return { leaf: 0.6, tint: both(G, FALLS.bronze, 0.35), flowers, gone: false };
  const early = F.form === 'bulb' && month >= 2; return early ? { leaf: 1, tint: G, flowers, gone: false } : { leaf: 0, tint: G, flowers, gone: herb && !flowers };
}
