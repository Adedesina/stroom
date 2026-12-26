// living.js: seats and tables for living and dining rooms. How a family is written: src/goods.js. Checked by tools/goods.py
// small helpers
const ring = (u, v, ru, rv, n = 14, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n }, (_, i) => { const a = a0 + ((a1 - a0) * i) / (a1 - a0 < 6 ? n - 1 : n); return [u + ru * Math.cos(a), v + rv * Math.sin(a)]; });
const rect = (p, s, u0, v0, z0, u1, v1, z1, o) => p.box(s, u0, v0, z0, u1, v1, z1, o);
const cushions = (p, s, u0, u1, n, v0, v1, z0, z1, soft = 1.5) => { const k = (u1 - u0) / n; for (let i = 0; i < n; i++) p.box(s, u0 + i * k + 0.2, v0, z0, u0 + (i + 1) * k - 0.2, v1, z1, { soft }); return p; };
const count = (len, each) => Math.max(1, Math.round(len / each));
const slabTop = (p, s, w, d, h, t = 1.5, r = 0.5) => p.box(s, 0, 0, h - t, w, d, h, { r }).top(0, 0, w, d, h);
// a round or oval top
const disc = (p, s, w, d, z0, z1) => { const R = ring(w / 2, d / 2, w / 2, d / 2, 18); p.slab(s, R, z0, z1); return p.topRing(R, z1); };
// open shelves between two sides
const shelves = (p, s, w, d, zs, u0 = 0, u1 = w) => { for (const z of zs) p.box(s, u0, 0, z - 0.8, u1, d, z).top(u0, 0, u1, d, z); return p; };
export default [
  { id: 'sofa_track', n: 'Track arm sofa', kind: 'Seating', rooms: 'Living', alias: 'couch settee modern', base: 'sofa',
    sizes: [['3 seat', 84, 37, 33], ['2 seat', 62, 37, 33], ['4 seat', 102, 38, 33]], colors: { fabric: 'linen', cushions: 'linen', legs: 'walnut' },
    looks: [['Boucle', { fabric: 'boucle', cushions: 'boucle', legs: 'oak' }], ['Tan leather', { fabric: 'leather tan', cushions: 'leather tan', legs: 'black' }], ['Green velvet', { fabric: 'velvet', cushions: 'velvet', legs: 'brass' }]],
    make(p, w, d, h) {
      const a = 5, n = Math.max(1, Math.round((w - a * 2) / 25)), k = (w - a * 2) / n; p.legs('legs', { inset: 3.5, z: 5, r: 0.8 }).box('fabric', 0, 0, 5, w, d, 11, { r: 2 }).box('fabric', 0, 0, 11, w, 8, h - 4, { r: 2, soft: 1.5 });
      for (const u of [0, w - a]) p.box('fabric', u, 0, 11, u + a, d, 24, { soft: 1 });
      for (let i = 0; i < n; i++) p.box('cushions', a + i * k + 0.2, 8, 11, a + (i + 1) * k - 0.2, d + 0.5, 18, { soft: 1.5 }).box('cushions', a + i * k + 0.4, 6, 18, a + (i + 1) * k - 0.4, 14, h, { soft: 2.2 });
    } },
  { id: 'chair_windsor_2', n: 'Spindle back chair', kind: 'Seating', rooms: 'Dining,Kitchen', alias: 'windsor dining chair wood', base: 'block',
    sizes: [['Chair', 20, 20, 34]], colors: { wood: 'oak' }, looks: [['Black', { wood: 'black' }], ['Walnut', { wood: 'walnut' }]],
    make(p, w, d, h) { p.legs('wood', { inset: 4, z: 17, r: 0.8, splay: 2.5 }).box('wood', 1, 2, 16.5, w - 1, d, 18, { r: 5 }); for (let i = 0; i < 7; i++) { const u = 3 + (i * (w - 6)) / 6; p.bar('wood', [u, 3.5, 18], [u + (u - w / 2) * 0.12, 1, h - 1.5], 0.35); } p.box('wood', 1, 0, h - 2.5, w - 1, 1.6, h, { r: 0.7 }); } },
  { id: 'table_trestle', n: 'Trestle dining table', kind: 'Tables', rooms: 'Dining', alias: 'farmhouse wood', base: 'dining4',
    sizes: [['For 6', 72, 38, 30], ['For 8', 96, 40, 30], ['For 10', 120, 42, 30]], colors: { top: 'oak', frame: 'black' }, looks: [['All walnut', { top: 'walnut', frame: 'walnut' }], ['Marble', { top: 'marble', frame: 'brass' }]],
    make(p, w, d, h) { p.box('top', 0, 0, h - 1.5, w, d, h, { r: 1 }).top(0, 0, w, d, h); for (const u of [w * 0.18, w * 0.82]) p.bar('frame', [u, 3, 0], [u, d * 0.42, h - 1.5], 1, 1, 4).bar('frame', [u, d - 3, 0], [u, d * 0.58, h - 1.5], 1, 1, 4); p.bar('frame', [w * 0.18, d / 2, h * 0.45], [w * 0.82, d / 2, h * 0.45], 0.9, 0.9, 4); } },
  { id: 'sofa_rolled', n: 'Rolled arm sofa', kind: 'Seating', rooms: 'Living', alias: 'couch settee traditional english', base: 'sofa',
    sizes: [['3 seat', 86, 38, 35], ['2 seat', 64, 37, 35]], colors: { fabric: 'beige', legs: 'walnut' },
    looks: [['Navy velvet', { fabric: 'navy', legs: 'black wood' }], ['Tan leather', { fabric: 'leather tan', legs: 'walnut' }]],
    make(p, w, d, h) { const a = 8; p.legs('legs', { inset: 4, z: 6, r: 1.3, taper: 0.55 }).box('fabric', 1, 0, 6, w - 1, d - 1, 13, { r: 2 }).box('fabric', a - 2, 0, 13, w - a + 2, 9, h, { r: 3, soft: 3 });
      for (const u of [a / 2, w - a / 2]) { p.box('fabric', u - a / 2 + 1.5, 1, 13, u + a / 2 - 1.5, d - 1, 21); p.bar('fabric', [u, 1, 21], [u, d - 0.5, 21], a / 2 - 0.3, a / 2 - 0.3, 10); }
      cushions(p, 'fabric', a, w - a, count(w - a * 2, 30), 8, d, 13, 19, 2); } },
  { id: 'sofa_chesterfield', n: 'Chesterfield sofa', kind: 'Seating', rooms: 'Living,Office', alias: 'couch button tufted leather classic', base: 'sofa',
    sizes: [['3 seat', 88, 38, 30], ['2 seat', 65, 37, 30], ['4 seat', 104, 39, 30]], colors: { leather: 'leather brown', feet: 'black wood' },
    looks: [['Green velvet', { leather: 'velvet', feet: 'walnut' }], ['Black leather', { leather: 'leather black', feet: 'black wood' }]],
    make(p, w, d, h) { const a = 9, r = 4.2; for (const u of [3.5, w - 3.5]) for (const v of [3.5, d - 3.5]) p.turn('feet', u, v, [[1.2, 0], [2.6, 2], [1.8, 4]], { n: 8 }); p.box('leather', 0, 0, 4, w, d - 1, 13, { r: 2 });
      p.box('leather', 2, 1, 13, w - 2, 7, h - r).bar('leather', [0.3, r, h - r], [w - 0.3, r, h - r], r, r, 10);
      for (const u of [r, w - r]) p.box('leather', u - 2.5, 4, 13, u + 2.5, d - 1.5, h - r).bar('leather', [u, 2, h - r], [u, d - 0.5, h - r], r, r, 10);
      cushions(p, 'leather', a, w - a, count(w - a * 2, 24), 7, d, 13, 19, 2);
      for (let z = 0; z < 2; z++) for (let u = a + 3 + z * 4; u < w - a - 2; u += 8) p.box('feet', u, 6.8, 21 + z * 3.5, u + 0.8, 7.4, 21.8 + z * 3.5); } },
  { id: 'sofa_tuxedo', n: 'Tuxedo sofa', kind: 'Seating', rooms: 'Living,Office', alias: 'couch square arm formal', base: 'sofa',
    sizes: [['3 seat', 84, 35, 30], ['2 seat', 60, 34, 30]], colors: { fabric: 'velvet', legs: 'brass' },
    looks: [['Cream boucle', { fabric: 'boucle', legs: 'walnut' }], ['Black leather', { fabric: 'leather black', legs: 'chrome' }]],
    make(p, w, d, h) { const a = 5; p.legs('legs', { inset: 2.5, z: 7, r: 1, square: true }).box('fabric', 0, 0, 7, w, d, 13);
      p.box('fabric', 0, 0, 13, w, 6, h, { soft: 0.8 }); for (const u of [0, w - a]) p.box('fabric', u, 6, 13, u + a, d, h, { soft: 0.8 });
      cushions(p, 'fabric', a, w - a, count(w - a * 2, 36), 6, d, 13, 19, 1.2); } },
  { id: 'sofa_midcentury', n: 'Mid-century sofa on legs', kind: 'Seating', rooms: 'Living', alias: 'couch retro scandi tapered legs', base: 'sofa',
    sizes: [['3 seat', 80, 34, 32], ['2 seat', 58, 33, 32]], colors: { fabric: 'mustard', frame: 'walnut' },
    looks: [['Teal and teak', { fabric: 'teal', frame: 'teak' }], ['Grey and oak', { fabric: 'grey', frame: 'oak' }]],
    make(p, w, d, h) { p.legs('frame', { inset: 4, z: 9, r: 1.1, splay: 2, taper: 0.45 }).box('frame', 0, 1, 9, w, d, 12, { r: 1 });
      for (const u of [0, w - 2.5]) p.side('frame', [[2, 12], [d - 2, 12], [d, 23], [3, 24]], u, u + 2.5);
      const n = count(w - 5, 27); cushions(p, 'fabric', 2.5, w - 2.5, n, 6, d, 12, 18, 2); const k = (w - 5) / n;
      for (let i = 0; i < n; i++) p.side('fabric', [[3, 17], [9, 17], [6, h], [0, h - 1]], 2.7 + i * k, 2.3 + (i + 1) * k); } },
  { id: 'sofa_modular_low', n: 'Low modular sofa', kind: 'Seating', rooms: 'Living', alias: 'couch floor lounge deep sectional blocks', base: 'sofa',
    sizes: [['3 piece', 108, 40, 27], ['2 piece', 72, 40, 27], ['4 piece', 144, 40, 27]], colors: { base: 'boucle', cushions: 'boucle' },
    looks: [['Sage', { base: 'sage', cushions: 'sage' }], ['Charcoal', { base: 'charcoal', cushions: 'grey' }]],
    make(p, w, d, h) { const n = count(w, 36), k = w / n; for (let i = 0; i < n; i++) p.box('base', i * k + 0.2, 0, 0.5, (i + 1) * k - 0.2, d, 11, { r: 4, soft: 2 }).box('cushions', i * k + 0.6, 10, 11, (i + 1) * k - 0.6, d - 0.5, 16, { r: 4, soft: 2 }).box('cushions', i * k + 0.4, 0, 11, (i + 1) * k - 0.4, 11, h, { r: 4, soft: 4 }); } },
  { id: 'sofa_sectional', n: 'Sectional sofa with chaise', kind: 'Seating', rooms: 'Living', alias: 'couch l shaped corner chaise left', base: 'sofa',
    sizes: [['Large', 108, 64, 33], ['Small', 86, 60, 33], ['Extra large', 128, 70, 33]], colors: { fabric: 'light grey', legs: 'black' },
    looks: [['Oatmeal', { fabric: 'linen', legs: 'oak' }], ['Navy', { fabric: 'navy', legs: 'walnut' }]],
    make(p, w, d, h) { const a = 5, s = Math.min(38, d), c = (w - a * 2) / 3;
      for (const [u, v] of [[3, 3], [w - 3, 3], [w - 3, s - 3], [3, d - 3], [a + c - 2, d - 3]]) p.cyl('legs', u, v, 0, 4, 1, 1, 8);
      p.box('fabric', 0, 0, 4, w, s, 11, { r: 1.5 }).box('fabric', 0, s, 4, a + c, d, 11, { r: 1.5 }).box('fabric', 0, 0, 11, w, 8, h - 4, { soft: 1.5 }).box('fabric', 0, 8, 11, a, s, 24, { soft: 1 }).box('fabric', w - a, 8, 11, w, s, 24, { soft: 1 });
      p.box('fabric', a, 8, 11, a + c, d, 18, { soft: 1.5 }); cushions(p, 'fabric', a + c, w - a, 2, 8, s, 11, 18); cushions(p, 'fabric', a, w - a, 3, 6, 14, 18, h, 2.2); } },
  { id: 'sofa_sleeper', n: 'Sleeper sofa', kind: 'Seating', rooms: 'Living,Office,Bedroom', alias: 'sofa bed pull out couch guest', base: 'sofa',
    sizes: [['Queen', 80, 38, 35], ['Full', 72, 38, 35], ['Twin', 56, 38, 35]], colors: { fabric: 'grey', pull: 'black' },
    looks: [['Denim', { fabric: 'blue', pull: 'leather tan' }], ['Beige', { fabric: 'beige', pull: 'walnut' }]],
    make(p, w, d, h) { const a = 7; p.box('fabric', 0, 0, 0, w, d - 1, 8).box('fabric', a, d - 2, 2, w - a, d - 0.6, 11).box('pull', w / 2 - 5, d - 0.6, 7, w / 2 + 5, d, 8.5);
      for (const u of [0, w - a]) p.box('fabric', u, 0, 8, u + a, d - 1, 25, { r: 3, soft: 2 });
      p.box('fabric', a, 0, 8, w - a, 8, h - 5, { soft: 1.5 }); cushions(p, 'fabric', a, w - a, 2, 8, d - 1, 11, 19, 1.5); cushions(p, 'fabric', a, w - a, 2, 6, 15, 19, h, 3); } },
  { id: 'sofa_curved', n: 'Curved sofa', kind: 'Seating', rooms: 'Living', alias: 'couch crescent kidney rounded', base: 'sofa',
    sizes: [['Large', 96, 42, 30], ['Small', 72, 36, 30]], colors: { fabric: 'boucle', plinth: 'walnut' },
    looks: [['Rust velvet', { fabric: 'terracotta', plinth: 'black wood' }], ['Green velvet', { fabric: 'velvet', plinth: 'brass' }]],
    make(p, w, d, h) { const bend = d * 0.3, t = d - bend, m = 7, Y = (x) => bend * (2 * x - 1) ** 2, seg = (slot, i, v0, v1, z0, z1, g = 0) => { const a = i / m + g, b = (i + 1) / m - g; p.slab(slot, [[a * w, Y(a) + v0], [b * w, Y(b) + v0], [b * w, Y(b) + v1], [a * w, Y(a) + v1]], z0, z1); };
      for (let i = 0; i < m; i++) { seg('plinth', i, 2, t - 3, 0, 3, i === 0 || i === m - 1 ? 0.02 : 0); seg('fabric', i, 0, t, 3, 14); seg('fabric', i, 0, 7, 14, h); seg('fabric', i, 7, t, 14, 18, 0.003); } } },
  { id: 'sofa_camelback', n: 'Camelback sofa', kind: 'Seating', rooms: 'Living', alias: 'couch humped back antique traditional', base: 'sofa',
    sizes: [['3 seat', 84, 35, 37], ['2 seat', 62, 34, 36]], colors: { fabric: 'sage', legs: 'mahogany' },
    looks: [['Cream', { fabric: 'cream', legs: 'walnut' }], ['Burgundy', { fabric: 'burgundy', legs: 'black wood' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 3, z: 9, r: 1.2, taper: 0.7, square: true }).box('fabric', 0, 0, 9, w, d, 17, { r: 1 });
      p.panel('fabric', [[2, 17], [w - 2, 17], [w - 2, h - 8], [w * 0.82, h - 9], [w * 0.68, h - 3], [w * 0.5, h], [w * 0.32, h - 3], [w * 0.18, h - 9], [2, h - 8]], 0, 7);
      for (const u of [3.5, w - 3.5]) p.box('fabric', u - 2.5, 5, 17, u + 2.5, d - 1, 23).bar('fabric', [u, 3, 24], [u, d - 0.5, 24], 3.5, 3.5, 10);
      p.box('fabric', 6, 7, 17, w - 6, d, 21, { soft: 1.5 }); } },
  { id: 'sofa_cane', n: 'Cane sided sofa', kind: 'Seating', rooms: 'Living', alias: 'couch rattan webbing wood frame', base: 'sofa',
    sizes: [['3 seat', 80, 34, 31], ['2 seat', 56, 33, 31]], colors: { frame: 'oak', cane: 'cane', cushions: 'cream' },
    looks: [['Black and natural', { frame: 'black wood', cane: 'cane', cushions: 'linen' }], ['Walnut and olive', { frame: 'walnut', cane: 'rattan', cushions: 'olive' }]],
    make(p, w, d, h) { p.legs('frame', { inset: 1.2, z: 10, r: 1.2, square: true, taper: 1 }).box('frame', 0, 0, 10, w, d, 12);
      for (const u of [0, w - 2]) p.box('cane', u + 0.6, 2, 12, u + 1.4, d - 2, 22).box('frame', u, 0, 22, u + 2, d, 24).box('frame', u, d - 2, 12, u + 2, d, 22).box('frame', u, 0, 12, u + 2, 2, 22);
      p.box('cane', 2, 0.6, 12, w - 2, 1.4, 22).box('frame', 0, 0, 22, w, 2, 24);
      const n = count(w - 4, 26); cushions(p, 'cushions', 2, w - 2, n, 2, d, 12, 18, 2); cushions(p, 'cushions', 2, w - 2, n, 2, 9, 18, h, 3); } },
  { id: 'sofa_slipcover', n: 'Slipcovered sofa', kind: 'Seating', rooms: 'Living', alias: 'couch skirted loose cover basic farmhouse', base: 'sofa',
    sizes: [['3 seat', 84, 38, 34], ['2 seat', 64, 37, 34]], colors: { cover: 'cotton' },
    looks: [['Linen', { cover: 'linen' }], ['Blue', { cover: 'sky blue' }], ['Grey', { cover: 'light grey' }]],
    make(p, w, d, h) { const a = 8; p.box('cover', 0.3, 0.3, 0.3, w - 0.3, d - 0.3, 12, { r: 1.5 });
      for (const u of [0, w - a]) p.box('cover', u, 0, 12, u + a, d, 24, { r: 3, soft: 3 });
      p.box('cover', a, 0, 12, w - a, 9, h - 5, { soft: 2 }); cushions(p, 'cover', a, w - a, 3, 9, d, 12, 19, 2.5); cushions(p, 'cover', a, w - a, 3, 6, 16, 19, h, 4); } },
  { id: 'sofa_basic', n: 'Basic 2 seat sofa', kind: 'Seating', rooms: 'Living,Office,Bedroom', alias: 'couch budget flat pack loveseat small cheap', base: 'sofa',
    sizes: [['2 seat', 56, 31, 30], ['3 seat', 76, 32, 30]], colors: { fabric: 'charcoal', legs: 'birch' },
    looks: [['Grey', { fabric: 'grey', legs: 'black' }], ['Red', { fabric: 'red', legs: 'birch' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 2.5, z: 6, r: 1, taper: 1, square: true }).box('fabric', 3, 2, 6, w - 3, d, 16, { r: 1 }).box('fabric', 3, 0, 14, w - 3, 6, h, { r: 1, soft: 1 });
      for (const u of [0, w - 3]) p.box('fabric', u, 0, 6, u + 3, d, 22, { r: 1 }); } },
  { id: 'sofa_settee', n: 'Settee bench', kind: 'Seating', rooms: 'Living,Dining', alias: 'small sofa loveseat upholstered dining banquette', base: 'sofa',
    sizes: [['Small', 52, 28, 36], ['Wide', 68, 29, 36]], colors: { fabric: 'blush', legs: 'walnut' },
    looks: [['Linen and oak', { fabric: 'linen', legs: 'oak' }], ['Teal', { fabric: 'teal', legs: 'black wood' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 3, z: 14, r: 1.1, splay: 1.5, taper: 0.5 }).box('fabric', 0, 1, 14, w, d, 19, { r: 2, soft: 1.5 }).panel('fabric', [[1, 19], [w - 1, 19], [w - 1, h - 4], [w - 6, h], [6, h], [1, h - 4]], 0, 3.5);
      for (const u of [0, w - 2.5]) p.side('fabric', [[2, 19], [d - 4, 19], [d - 6, 25], [2, 28]], u, u + 2.5); } },
  { id: 'daybed_frame', n: 'Daybed', kind: 'Seating', rooms: 'Living,Office,Bedroom', alias: 'day bed guest couch', base: 'sofa',
    sizes: [['Twin', 80, 41, 35], ['Narrow', 76, 32, 32]], colors: { frame: 'white wood', mattress: 'linen', bolsters: 'sage' },
    looks: [['Oak', { frame: 'oak', mattress: 'cream', bolsters: 'terracotta' }], ['Black iron', { frame: 'iron', mattress: 'cotton', bolsters: 'navy' }]],
    make(p, w, d, h) { p.legs('frame', { inset: 1.5, z: 9, r: 1.5, taper: 1, square: true }).box('frame', 0, 0, 9, w, d, 13);
      for (const u of [0, w - 2]) p.box('frame', u, 0, 13, u + 2, d, 27); p.box('frame', 2, 0, 24, w - 2, 1.5, h);
      for (let i = 1; i < 8; i++) p.box('frame', (i * w) / 8 - 1, 0.2, 13, (i * w) / 8 + 1, 1.2, 24);
      p.box('mattress', 2, 1.5, 13, w - 2, d, 20, { soft: 2 }); for (const u of [6, w - 6]) p.bar('bolsters', [u, 3, 24], [u, d - 2, 24], 4, 4, 10); } },
  { id: 'daybed_chaise', n: 'Chaise longue', kind: 'Seating', rooms: 'Living,Bedroom', alias: 'chaise lounge recamier fainting couch', base: 'sofa',
    sizes: [['Standard', 66, 30, 32], ['Long', 76, 34, 33]], colors: { fabric: 'velvet', legs: 'black wood' },
    looks: [['Cream', { fabric: 'boucle', legs: 'walnut' }], ['Blush', { fabric: 'blush', legs: 'brass' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 3.5, z: 8, r: 1.2, splay: 1.5, taper: 0.45 }).box('fabric', 0, 0, 8, w, d, 17, { r: 4, soft: 2.5 });
      p.panel('fabric', [[0.5, 16], [18, 16], [14, 22], [9, h - 2], [4, h], [0.5, h - 4]], 1, d - 1).box('fabric', 0.5, 0, 16, w * 0.6, 5, 25, { r: 2, soft: 2 }); } },
  { id: 'armchair_wingback', n: 'Wingback armchair', kind: 'Seating', rooms: 'Living,Office,Bedroom', alias: 'wing chair fireside high back', base: 'armchair',
    sizes: [['Standard', 31, 33, 43], ['Grand', 34, 36, 46]], colors: { fabric: 'burgundy', legs: 'walnut' },
    looks: [['Grey wool', { fabric: 'wool', legs: 'black wood' }], ['Tan leather', { fabric: 'leather tan', legs: 'mahogany' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 3, z: 9, r: 1.3, splay: 1, taper: 0.5 }).box('fabric', 0, 2, 9, w, d - 1, 15, { r: 2 }).box('fabric', 3, 0, 15, w - 3, 7, h, { r: 3, soft: 2.5 }).box('fabric', 5, 7, 15, w - 5, d, 20, { soft: 1.5 });
      for (const u of [0, w - 4]) p.side('fabric', [[1, 25], [11, 25], [8, 30], [13, h - 7], [9, h - 2], [1, h - 1]], u + 0.5, u + 3.5).box('fabric', u, 2, 15, u + 4, d - 4, 23).bar('fabric', [u + 2, 4, 24], [u + 2, d - 2, 24], 2.3, 2.3, 8); } },
  { id: 'armchair_club', n: 'Club chair', kind: 'Seating', rooms: 'Living,Office', alias: 'leather armchair deep lounge', base: 'armchair',
    sizes: [['Standard', 35, 36, 31], ['Large', 40, 39, 33]], colors: { leather: 'leather tan', feet: 'black wood' },
    looks: [['Brown leather', { leather: 'leather brown', feet: 'walnut' }], ['Black leather', { leather: 'leather black', feet: 'black wood' }]],
    make(p, w, d, h) { for (const u of [4, w - 4]) for (const v of [4, d - 4]) p.cyl('feet', u, v, 0, 3, 1.3, 2, 8); p.box('leather', 1, 0, 3, w - 1, d - 1, 12, { r: 4 }).box('leather', 4, 0, 12, w - 4, 10, h, { r: 5, soft: 4 });
      for (const u of [0, w - 9]) p.box('leather', u, 3, 12, u + 9, d, 24, { r: 4, soft: 4.5 }); p.box('leather', 9, 9, 12, w - 9, d, 19, { soft: 2.5 }); } },
  { id: 'armchair_barrel', n: 'Barrel chair', kind: 'Seating', rooms: 'Living,Office,Bedroom', alias: 'tub chair swivel round accent', base: 'armchair',
    sizes: [['Standard', 30, 30, 30], ['Wide', 35, 33, 31]], colors: { fabric: 'boucle', base: 'black' },
    looks: [['Green velvet', { fabric: 'velvet', base: 'brass' }], ['Mustard', { fabric: 'mustard', base: 'walnut' }]],
    make(p, w, d, h) { const cu = w / 2, cv = d / 2, out = ring(cu, cv, w / 2, d / 2, 12, Math.PI * 0.82, Math.PI * 2.18), inn = ring(cu, cv, w / 2 - 4.5, d / 2 - 4.5, 12, Math.PI * 0.82, Math.PI * 2.18).reverse();
      p.cyl('base', cu, cv, 0, 3, Math.min(w, d) * 0.34, Math.min(w, d) * 0.28, 12).turn('fabric', cu, cv, [[w * 0.4, 3], [w / 2 - 0.5, 7], [w / 2 - 0.5, 14]], { sq: d / w }).slab('fabric', [...out, ...inn], 15, h).turn('fabric', cu, cv + 1, [[w / 2 - 5, 15], [w / 2 - 5, 18], [w / 2 - 7, 19]], { sq: d / w }); } },
  { id: 'armchair_lounge_shell', n: 'Shell lounge chair with ottoman', kind: 'Seating', rooms: 'Living,Office', alias: 'recliner swivel leather plywood lounger footstool', base: 'armchair',
    sizes: [['With ottoman', 33, 58, 33], ['Large', 35, 62, 35]], colors: { shell: 'walnut', leather: 'leather black', base: 'aluminum' },
    looks: [['Rosewood and tan', { shell: 'mahogany', leather: 'leather tan', base: 'black' }], ['White and white', { shell: 'white wood', leather: 'leather white', base: 'chrome' }]],
    make(p, w, d, h) { const cu = w / 2, star = (v, z, r) => { for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) p.bar('base', [cu, v, 3], [cu + a * r, v + b * r, 0.8], 0.8, 0.6); p.cyl('base', cu, v, 2, z, 1.2); };
      const vc = 17, vo = d - 8; star(vc, 11, 10); star(vo, 10, 6.5);
      p.box('shell', 1, 8, 11, w - 1, 31, 14, { r: 5 }).box('leather', 3.5, 10, 14, w - 3.5, 32, 19, { r: 3, soft: 2 }).side('shell', [[9, 13], [13, 14], [6, h - 1], [2, h - 2]], 3, w - 3).side('leather', [[11, 18], [15, 19], [9, h], [5, h - 1]], 4.5, w - 4.5);
      for (const u of [0, w - 4]) p.box('leather', u, 10, 21, u + 4, 27, 24, { r: 1.5, soft: 1.2 }).box('shell', u + 1, 14, 12, u + 3, 18, 21);
      p.box('shell', 5, d - 17, 10, w - 5, d, 13, { r: 5 }).box('leather', 6, d - 16, 13, w - 6, d - 1, 17, { r: 3, soft: 2 }); } },
  { id: 'chair_sling', n: 'Sling lounge chair', kind: 'Seating', rooms: 'Living,Office', alias: 'leather strap butterfly safari', base: 'armchair',
    sizes: [['Standard', 27, 30, 31]], colors: { frame: 'black', sling: 'leather tan' },
    looks: [['Canvas on oak', { frame: 'oak', sling: 'canvas' }], ['Black on chrome', { frame: 'chrome', sling: 'leather black' }]],
    make(p, w, d, h) { for (const u of [1, w - 1]) p.bar('frame', [u, 1, 0], [u, d - 4, 21], 0.8).bar('frame', [u, d - 1, 0], [u, 3, h - 1], 0.8).bar('frame', [u, d - 4, 21], [u, 7, 22], 1);
      p.side('sling', [[2, h], [8, 19], [13, 12], [d - 3, 17], [d - 2, 19], [d - 4, 19.5], [13, 14.5], [10, 20], [4, h]], 1.8, w - 1.8); } },
  { id: 'chair_papasan', n: 'Papasan chair', kind: 'Seating', rooms: 'Living,Bedroom', alias: 'round bowl rattan moon chair', base: 'armchair',
    sizes: [['Standard', 42, 42, 36], ['Small', 32, 32, 30]], colors: { frame: 'rattan', cushion: 'cream' },
    looks: [['Dark and green', { frame: 'walnut', cushion: 'olive' }], ['Natural and rust', { frame: 'bamboo', cushion: 'terracotta' }]],
    make(p, w, d, h) { const cu = w / 2, cv = d / 2, r = Math.min(w, d) / 2, k = 0.5, c = 1 / Math.hypot(1, k), zc = h - r * k * c - 2, at = (t) => [cu, cv + t * k * c, zc + t * c];
      p.turn('frame', cu, cv, [[r * 0.62, 0], [r * 0.38, h * 0.16], [r * 0.5, zc - r * 0.2]], { n: 12 }).bar('frame', at(-4), at(-1), r * 0.6, r - 0.3, 14).bar('cushion', at(-1), at(1.6), r - 1, r - 2.5, 14).bar('cushion', at(1.6), at(2), r * 0.45, r * 0.4, 12); } },
  { id: 'chair_recliner', n: 'Recliner', kind: 'Seating', rooms: 'Living', alias: 'reclining armchair lazy chair', base: 'armchair',
    sizes: [['Standard', 35, 38, 41], ['Small', 30, 34, 39]], colors: { fabric: 'brown', lever: 'black' },
    looks: [['Grey', { fabric: 'grey', lever: 'chrome' }], ['Black leather', { fabric: 'leather black', lever: 'black' }]],
    make(p, w, d, h) { p.box('fabric', 2, 2, 0, w - 2, d - 3, 11); for (const u of [0, w - 7]) p.box('fabric', u, 4, 0, u + 7, d - 1, 24, { r: 3, soft: 3 });
      p.box('fabric', 7, d - 5, 3, w - 7, d, 16, { soft: 2 }).box('fabric', 7, 9, 11, w - 7, d - 4, 20, { soft: 3 }).side('fabric', [[5, 11], [13, 12], [10, 26], [8, h - 2], [2, h], [0, h - 3]], 5, w - 5);
      p.side('fabric', [[9, 27], [12.5, 29], [10, h - 9], [7, h - 9]], 7, w - 7).bar('lever', [w - 0.6, d * 0.5, 14], [w - 0.6, d * 0.68, 19], 0.6); } },
  { id: 'chair_rocking_2', n: 'Rocking chair', kind: 'Seating', rooms: 'Living,Bedroom', alias: 'rocker nursery porch', base: 'armchair',
    sizes: [['Standard', 25, 34, 42], ['Small', 22, 30, 36]], colors: { wood: 'oak', cushion: 'linen' },
    looks: [['Black', { wood: 'black wood', cushion: 'charcoal' }], ['White', { wood: 'white wood', cushion: 'sage' }]],
    make(p, w, d, h) { for (const u of [2, w - 2]) p.tube('wood', [[u, 1, 3.5], [u, d * 0.25, 1.3], [u, d * 0.55, 0.9], [u, d * 0.8, 1.6], [u, d - 1, 4]], 0.9).bar('wood', [u, d * 0.3, 1.5], [u, 9, h - 1], 0.9).bar('wood', [u, d * 0.75, 1.8], [u, d * 0.72, 24], 0.9).bar('wood', [u, 13, 24], [u, d * 0.8, 24], 1);
      p.box('wood', 2, 11, 15, w - 2, d * 0.8, 17, { r: 1 }).box('cushion', 3, 13, 17, w - 3, d * 0.8, 19, { r: 2, soft: 0.9 }).bar('wood', [2, 9.5, h - 1.5], [w - 2, 9.5, h - 1.5], 1.5); for (let i = 1; i < 5; i++) { const u = 2 + (i * (w - 4)) / 5; p.bar('wood', [u, d * 0.34, 17], [u, 9.5, h - 2], 0.6); } } },
  { id: 'chair_slipper_2', n: 'Slipper chair', kind: 'Seating', rooms: 'Living,Bedroom', alias: 'armless accent chair low', base: 'armchair',
    sizes: [['Standard', 24, 29, 32], ['Wide', 28, 31, 33]], colors: { fabric: 'blush', legs: 'walnut' },
    looks: [['Navy', { fabric: 'navy', legs: 'brass' }], ['Stone', { fabric: 'linen', legs: 'oak' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 2.5, z: 8, r: 1, splay: 1, taper: 0.5 }).box('fabric', 0, 1, 8, w, d, 17, { r: 2, soft: 1.5 }).side('fabric', [[1, 16], [8, 16], [5, h], [0, h - 1]], 0.5, w - 0.5); } },
  { id: 'chair_easy_wood', n: 'Wood frame easy chair', kind: 'Seating', rooms: 'Living,Office,Bedroom', alias: 'basic bentwood armchair flat pack budget', base: 'armchair',
    sizes: [['Standard', 27, 32, 39]], colors: { frame: 'birch', cushion: 'beige' },
    looks: [['Black brown', { frame: 'black wood', cushion: 'charcoal' }], ['Oak and teal', { frame: 'oak', cushion: 'teal' }]],
    make(p, w, d, h) { for (const u of [1.2, w - 1.2]) p.tube('frame', [[u, 3, 0.8], [u, d - 2, 0.8], [u, d - 1.2, 12], [u, d - 3, 22], [u, 7, 23]], 1.1, 4).bar('frame', [u, 12, 1], [u, 2, h - 2], 1.1, 1.1, 4);
      p.side('cushion', [[9, 13], [d - 3, 15], [d - 3, 18], [10, 16]], 2.3, w - 2.3).side('cushion', [[9, 15], [13, 16], [5, h], [1, h - 1]], 2.3, w - 2.3); } },
  { id: 'chair_cantilever_arm', n: 'Cantilever armchair', kind: 'Seating', rooms: 'Living,Office', alias: 'tubular steel lounge', base: 'armchair',
    sizes: [['Standard', 24, 28, 32]], colors: { frame: 'chrome', seat: 'leather black' },
    looks: [['Tan', { frame: 'chrome', seat: 'leather tan' }], ['Black frame canvas', { frame: 'black', seat: 'canvas' }]],
    make(p, w, d, h) { for (const u of [1, w - 1]) p.tube('frame', [[u, 3, 1], [u, d - 2, 1], [u, d - 1, 3], [u, d - 1, 22], [u, d - 3, 24], [u, 4, 24]], 0.9);
      p.bar('frame', [1, 3, 1], [w - 1, 3, 1], 0.9).box('seat', 2, 7, 15, w - 2, d - 1, 18, { r: 2, soft: 1 }).side('seat', [[6, 17], [9, 17], [4, h], [1, h]], 2, w - 2); } },
  { id: 'ottoman_square', n: 'Ottoman', kind: 'Seating', rooms: 'Living,Bedroom', alias: 'footstool footrest hassock storage', base: 'block',
    sizes: [['Square', 24, 24, 17], ['Rectangle', 40, 24, 17], ['Cocktail', 40, 40, 17]], colors: { fabric: 'linen', legs: 'walnut' },
    looks: [['Tan leather', { fabric: 'leather tan', legs: 'black wood' }], ['Green velvet', { fabric: 'velvet', legs: 'brass' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 2.5, z: 4, r: 1.2, square: true }).box('fabric', 0, 0, 4, w, d, h - 4, { r: 2 }).box('fabric', 0, 0, h - 4, w, d, h, { r: 2, soft: 1.8 }).top(2, 2, w - 2, d - 2, h); } },
  { id: 'pouf_round', n: 'Pouf', kind: 'Seating', rooms: 'Living,Bedroom,Kids', alias: 'pouffe bean floor cushion knitted', base: 'block',
    sizes: [['Round', 22, 22, 15], ['Large', 30, 30, 16]], colors: { cover: 'jute' },
    looks: [['Leather', { cover: 'leather tan' }], ['Cream knit', { cover: 'boucle' }], ['Charcoal', { cover: 'charcoal' }]],
    make(p, w, d, h) { p.turn('cover', w / 2, d / 2, [[w * 0.36, 0], [w * 0.48, h * 0.18], [w / 2, h * 0.5], [w * 0.48, h * 0.82], [w * 0.38, h * 0.96], [1, h]], { sq: d / w }); p.line(ring(w / 2, d / 2, w * 0.2, d * 0.2, 12), true); } },
  { id: 'bench_upholstered', n: 'Upholstered bench', kind: 'Seating', rooms: 'Living,Dining,Bedroom,Entry', alias: 'end of bed window seat', base: 'block',
    sizes: [['48 in', 48, 16, 18], ['60 in', 60, 18, 18]], colors: { seat: 'boucle', frame: 'black' },
    looks: [['Velvet and brass', { seat: 'velvet', frame: 'brass' }], ['Leather and oak', { seat: 'leather tan', frame: 'oak' }]],
    make(p, w, d, h) { p.legs('frame', { inset: 1.5, z: h - 4, r: 0.8, square: true, taper: 1 }).box('frame', 1, 1, h - 5, w - 1, d - 1, h - 4).box('seat', 0, 0, h - 4, w, d, h, { r: 2, soft: 1.5 }).top(1, 1, w - 1, d - 1, h); } },
  { id: 'bench_wood', n: 'Wood bench', kind: 'Seating', rooms: 'Dining,Kitchen,Entry', alias: 'dining bench plank farmhouse hall', base: 'block',
    sizes: [['48 in', 48, 14, 18], ['72 in', 72, 15, 18]], colors: { wood: 'pine' },
    looks: [['Oak', { wood: 'oak' }], ['Walnut', { wood: 'walnut' }], ['Black', { wood: 'black wood' }]],
    make(p, w, d, h) { p.box('wood', 0, 0, h - 1.8, w, d, h, { r: 0.4 }).top(0, 0, w, d, h); for (const u of [4, w - 6]) p.side('wood', [[1, 0], [4, 0], [d / 2, 5], [d - 4, 0], [d - 1, 0], [d - 2, h - 1.8], [2, h - 1.8]], u, u + 2); p.box('wood', 6, d / 2 - 1, h * 0.45, w - 6, d / 2 + 1, h * 0.55); } },
  { id: 'stool_round_2', n: 'Round stool', kind: 'Seating', rooms: 'Kitchen,Living,Bath', alias: 'milking step three leg basic', base: 'block',
    sizes: [['Low', 14, 14, 18], ['Tall', 15, 15, 24]], colors: { seat: 'birch', legs: 'birch' },
    looks: [['Black', { seat: 'black wood', legs: 'black wood' }], ['Oak seat white legs', { seat: 'oak', legs: 'white' }]],
    make(p, w, d, h) { const cu = w / 2, cv = d / 2; for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i * 2 * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a); p.bar('legs', [cu + c * (w / 2 - 0.9), cv + s * (d / 2 - 0.9), 0], [cu + c * w * 0.22, cv + s * d * 0.22, h - 1.5], 0.7, 0.9); } disc(p, 'seat', w, d, h - 1.8, h); } },
  { id: 'chair_ladder', n: 'Ladder back chair', kind: 'Seating', rooms: 'Dining,Kitchen', alias: 'rush seat slat country dining', base: 'block',
    sizes: [['Chair', 19, 19, 40]], colors: { wood: 'walnut', seat: 'jute' },
    looks: [['White', { wood: 'white wood', seat: 'jute' }], ['Black', { wood: 'black wood', seat: 'jute' }]],
    make(p, w, d, h) { for (const u of [1.2, w - 1.2]) p.bar('wood', [u, 1.2, 0], [u, 1.2, h], 1).bar('wood', [u, d - 1.2, 0], [u, d - 1.2, 18], 1);
      p.box('seat', 0.5, 1, 16.5, w - 0.5, d - 0.5, 18, { r: 1 }); for (const k of [0.6, 0.76, 0.91]) p.box('wood', 2, 0.6, h * k, w - 2, 1.8, h * k + 2.6); } },
  { id: 'chair_parsons', n: 'Upholstered dining chair', kind: 'Seating', rooms: 'Dining', alias: 'parsons fabric padded host', base: 'block',
    sizes: [['Chair', 20, 24, 37]], colors: { fabric: 'linen', legs: 'walnut' },
    looks: [['Velvet green', { fabric: 'velvet', legs: 'black wood' }], ['Leather', { fabric: 'leather brown', legs: 'oak' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 2, z: 15, r: 1, square: true }).box('fabric', 0, 2, 15, w, d, 19, { r: 2, soft: 1 }).side('fabric', [[2, 17], [6, 17], [3.5, h], [0, h - 0.5]], 0.5, w - 0.5); } },
  { id: 'chair_wishbone_2', n: 'Wishbone style chair', kind: 'Seating', rooms: 'Dining,Office', alias: 'y back curved rail cord seat', base: 'block',
    sizes: [['Chair', 22, 21, 30]], colors: { wood: 'oak', cord: 'cane' },
    looks: [['Black', { wood: 'black wood', cord: 'cane' }], ['Walnut', { wood: 'walnut', cord: 'jute' }]],
    make(p, w, d, h) { const R = [[1.2, d * 0.65, h - 2], [2, d * 0.3, h - 1], [w * 0.25, 2, h - 1], [w / 2, 1, h - 1], [w * 0.75, 2, h - 1], [w - 2, d * 0.3, h - 1], [w - 1.2, d * 0.65, h - 2]];
      p.tube('wood', R, 1).legs('wood', { inset: 2.5, z: 17, r: 0.8, splay: 1 }).box('cord', 1.5, 3, 16, w - 1.5, d, 18, { r: 2 });
      for (const u of [2.5, w - 2.5]) p.bar('wood', [u, 3, 17], [u < w / 2 ? 2 : w - 2, d * 0.3, h - 1], 0.8);
      p.panel('wood', [[w / 2 - 0.9, 18], [w / 2 + 0.9, 18], [w / 2 + 0.9, 22], [w / 2 + 3.5, h - 1], [w / 2 + 1.8, h - 1], [w / 2, 23.5], [w / 2 - 1.8, h - 1], [w / 2 - 3.5, h - 1], [w / 2 - 0.9, 22]], 1.6, 2.6); } },
  { id: 'chair_shell_2', n: 'Shell chair on metal legs', kind: 'Seating', rooms: 'Dining,Kitchen,Office', alias: 'molded plastic side chair modern', base: 'block',
    sizes: [['Chair', 19, 21, 32]], colors: { shell: 'white', legs: 'chrome' },
    looks: [['Black', { shell: 'black', legs: 'black' }], ['Mustard on oak', { shell: 'mustard', legs: 'oak' }], ['Teal', { shell: 'teal', legs: 'chrome' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 3.5, z: 17, r: 0.6, splay: 2.5, taper: 1 }).box('shell', 0.5, 4, 16.5, w - 0.5, d, 18.5, { r: 6 }).side('shell', [[5.5, 16.6], [8, 18], [4, 22], [2, h - 3], [0, h - 3], [2, 21]], 2, w - 2).panel('shell', ring(w / 2, h - 6, w / 2 - 1.5, 6, 14), 1, 2.6); } },
  { id: 'chair_crossback', n: 'Cross back chair', kind: 'Seating', rooms: 'Dining,Kitchen', alias: 'x back bistro farmhouse wedding', base: 'block',
    sizes: [['Chair', 19, 21, 35]], colors: { wood: 'oak', seat: 'cane' },
    looks: [['Black', { wood: 'black wood', seat: 'cane' }], ['White and linen', { wood: 'white wood', seat: 'linen' }]],
    make(p, w, d, h) { for (const u of [1.5, w - 1.5]) p.bar('wood', [u, 2, 0], [u, 2, h - 2], 0.9).bar('wood', [u, d - 2, 0], [u, d - 2, 17], 0.9);
      p.box('wood', 0.5, 1, 16, w - 0.5, d - 0.5, 17.5, { r: 2 }).box('seat', 2, 3, 17.5, w - 2, d - 2, 18.3, { r: 2 }).bar('wood', [2, 2, 21], [w - 2, 2, h - 4], 0.7).bar('wood', [w - 2, 2, 21], [2, 2, h - 4], 0.7).tube('wood', [[1.5, 2, h - 2], [w * 0.3, 1.4, h - 0.8], [w * 0.7, 1.4, h - 0.8], [w - 1.5, 2, h - 2]], 0.8); } },
  { id: 'chair_cantilever_cane', n: 'Cantilever cane chair', kind: 'Seating', rooms: 'Dining,Office', alias: 'breuer style tubular rattan dining', base: 'block',
    sizes: [['Chair', 19, 22, 32]], colors: { frame: 'chrome', wood: 'black wood', cane: 'cane' },
    looks: [['Natural beech', { frame: 'chrome', wood: 'light oak', cane: 'cane' }], ['All black', { frame: 'black', wood: 'black wood', cane: 'charcoal' }]],
    make(p, w, d, h) { for (const u of [1.5, w - 1.5]) p.tube('frame', [[u, 3, 0.8], [u, d - 2, 0.8], [u, d - 1, 3], [u, d - 1, 16], [u, d - 3, 17.5], [u, 4, 17.5], [u, 2, h - 6]], 0.7);
      p.bar('frame', [1.5, 3, 0.8], [w - 1.5, 3, 0.8], 0.7).box('wood', 0.5, 5, 17.5, w - 0.5, d, 19, { r: 2 }).box('cane', 2.5, 7, 19, w - 2.5, d - 2, 19.4).box('wood', 0.5, 0.6, h - 10, w - 0.5, 2.2, h, { r: 0.7 }).box('cane', 2.5, 2.2, h - 8, w - 2.5, 2.7, h - 2); } },
  { id: 'chair_basic', n: 'Basic pine chair', kind: 'Seating', rooms: 'Dining,Kitchen,Kids', alias: 'cheap wooden flat pack simple dining', base: 'block',
    sizes: [['Chair', 17, 19, 35], ['Child', 13, 13, 22]], colors: { wood: 'pine' },
    looks: [['White', { wood: 'white wood' }], ['Black', { wood: 'black wood' }], ['Red', { wood: 'red' }]],
    make(p, w, d, h) { const s = h * 0.51; for (const u of [0, w - 1.5]) p.box('wood', u, 0, 0, u + 1.5, 1.5, h).box('wood', u, d - 1.5, 0, u + 1.5, d, s - 1);
      p.box('wood', 0, 0, s - 1, w, d, s).box('wood', 1.5, 0.3, h - 3.5, w - 1.5, 1.2, h - 0.5).box('wood', 1.5, 0.3, h * 0.68, w - 1.5, 1.2, h * 0.68 + 2.5); } },
  { id: 'stool_counter', n: 'Counter stool', kind: 'Seating', rooms: 'Kitchen,Dining', alias: 'island breakfast bar stool with back 24', base: 'block',
    sizes: [['Counter', 18, 19, 36], ['Bar', 18, 19, 41]], colors: { seat: 'leather tan', frame: 'black' },
    looks: [['Oak and linen', { seat: 'linen', frame: 'oak' }], ['Brass and velvet', { seat: 'navy', frame: 'brass' }]],
    make(p, w, d, h) { const s = h - 11; p.legs('frame', { inset: 2.5, z: s - 2, r: 0.8, splay: 1.5, taper: 0.9 }); for (const [a, b] of [[[1.5, d - 1.6], [w - 1.5, d - 1.6]], [[1.5, 1.6], [1.5, d - 1.6]], [[w - 1.5, 1.6], [w - 1.5, d - 1.6]]]) p.bar('frame', [...a, 8], [...b, 8], 0.5);
      p.box('seat', 0.5, 1, s - 2, w - 0.5, d, s + 1, { r: 3, soft: 1 }).box('seat', 1.5, 0, h - 5, w - 1.5, 2.2, h, { r: 1, soft: 0.8 }); for (const u of [3, w - 3]) p.bar('frame', [u, 2, s], [u, 1, h - 4], 0.7); } },
  { id: 'stool_bar_2', n: 'Backless bar stool', kind: 'Seating', rooms: 'Kitchen,Dining,Basement', alias: 'pub saddle pedestal gas lift swivel', base: 'block',
    sizes: [['Bar', 16, 16, 30], ['Counter', 16, 16, 25]], colors: { seat: 'walnut', base: 'chrome' },
    looks: [['Black', { seat: 'leather black', base: 'black' }], ['Brass', { seat: 'leather tan', base: 'brass' }]],
    make(p, w, d, h) { const cu = w / 2, cv = d / 2; p.turn('base', cu, cv, [[w * 0.48, 0], [w * 0.46, 0.8], [2, 2], [1.1, 3], [1.1, h - 3]], { sq: d / w }); const R = ring(cu, cv, w * 0.33, d * 0.33, 10); p.tube('base', [...R, R[0]].map(([u, v]) => [u, v, h * 0.33]), 0.5, 4).bar('base', [cu - w * 0.33, cv, h * 0.33], [cu + w * 0.33, cv, h * 0.33], 0.4); disc(p, 'seat', w, d, h - 3, h); } },
  { id: 'table_pedestal', n: 'Round pedestal table', kind: 'Tables', rooms: 'Dining,Kitchen', alias: 'circular dining column', base: 'dining4',
    sizes: [['For 4', 48, 48, 30], ['For 2', 36, 36, 30], ['For 6', 60, 60, 30]], colors: { top: 'walnut', base: 'walnut' },
    looks: [['White and oak', { top: 'oak', base: 'white wood' }], ['Black', { top: 'black wood', base: 'black wood' }]],
    make(p, w, d, h) { disc(p, 'top', w, d, h - 1.5, h); p.turn('base', w / 2, d / 2, [[w * 0.28, 0], [w * 0.27, 1.5], [4, 3], [3, h * 0.35], [4.5, h * 0.5], [2.8, h * 0.7], [5, h - 1.5]], { sq: d / w }); } },
  { id: 'table_tulip', n: 'Tulip table', kind: 'Tables', rooms: 'Dining,Kitchen,Office', alias: 'round modern pedestal trumpet base', base: 'dining4',
    sizes: [['For 4', 42, 42, 29], ['For 2', 32, 32, 29], ['Oval for 6', 78, 48, 29]], colors: { top: 'marble', base: 'white' },
    looks: [['All white', { top: 'white', base: 'white' }], ['Black marble', { top: 'black marble', base: 'black' }]],
    make(p, w, d, h) { const m = Math.min(w, d); disc(p, 'top', w, d, h - 1, h); p.turn('base', w / 2, d / 2, [[m * 0.3, 0], [m * 0.24, 0.8], [m * 0.09, 3], [1.7, 9], [1.7, h * 0.7], [3, h - 4], [m * 0.14, h - 1]]); } },
  { id: 'table_extending', n: 'Extending dining table', kind: 'Tables', rooms: 'Dining', alias: 'extendable leaf drop flat pack', base: 'dining4',
    sizes: [['Closed', 55, 35, 30], ['Open', 79, 35, 30], ['Large open', 102, 39, 30]], colors: { top: 'birch', legs: 'white wood' },
    looks: [['All oak', { top: 'oak', legs: 'oak' }], ['Black brown', { top: 'black wood', legs: 'black wood' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 2.5, z: h - 1.4, r: 1.6, taper: 1, square: true }); for (const [a, b] of [[0, 0.32], [0.323, 0.677], [0.68, 1]]) p.box('top', a * w, 0, h - 1.4, b * w, d, h); p.top(0, 0, w, d, h).box('legs', 3, 2, h - 4.5, w - 3, 3.2, h - 1.4).box('legs', 3, d - 3.2, h - 4.5, w - 3, d - 2, h - 1.4); } },
  { id: 'table_glass_trestle', n: 'Glass table on trestles', kind: 'Tables', rooms: 'Dining,Office', alias: 'a frame sawhorse', base: 'dining4',
    sizes: [['For 6', 71, 36, 30], ['For 8', 86, 39, 30]], colors: { top: 'glass', trestles: 'oak' },
    looks: [['Smoked on black', { top: 'smoked glass', trestles: 'black' }], ['Clear on steel', { top: 'glass', trestles: 'chrome' }]],
    make(p, w, d, h) { for (const u of [w * 0.18, w * 0.82]) { for (const v of [5, d - 5]) for (const s of [-1, 1]) p.bar('trestles', [u + s * 6, v, 0], [u, v, h - 2], 0.9, 0.9, 4); p.box('trestles', u - 1.2, 2, h - 2.4, u + 1.2, d - 2, h - 0.6).bar('trestles', [u, 5, h * 0.35], [u, d - 5, h * 0.35], 0.6); } slabTop(p, 'top', w, d, h, 0.6); } },
  { id: 'table_basic', n: 'Basic pine table', kind: 'Tables', rooms: 'Dining,Kitchen,Kids', alias: 'cheap flat pack square leg kitchen', base: 'dining4',
    sizes: [['For 4', 47, 30, 30], ['For 2', 30, 30, 30], ['For 6', 60, 35, 30]], colors: { wood: 'pine' },
    looks: [['White', { wood: 'white wood' }], ['Black', { wood: 'black wood' }]],
    make(p, w, d, h) { slabTop(p, 'wood', w, d, h, 1, 0.2); p.legs('wood', { inset: 2, z: h - 1, r: 1.1, taper: 1, square: true }).box('wood', 2.5, 1.5, h - 4, w - 2.5, 2.3, h - 1).box('wood', 2.5, d - 2.3, h - 4, w - 2.5, d - 1.5, h - 1); } },
  { id: 'table_live_edge', n: 'Live edge table', kind: 'Tables', rooms: 'Dining,Office', alias: 'slab natural wood river u legs', base: 'dining4',
    sizes: [['For 8', 94, 40, 30], ['For 6', 72, 38, 30], ['For 10', 120, 44, 30]], colors: { slab: 'walnut', legs: 'black' },
    looks: [['Ash on brass', { slab: 'ash', legs: 'brass' }], ['Teak on steel', { slab: 'teak', legs: 'steel' }]],
    make(p, w, d, h) { const ks = [0, 0.14, 0.3, 0.47, 0.62, 0.8, 1], a = [2, 0, 1.6, 0.4, 2.2, 0.3, 1.4], R = [...ks.map((k, i) => [k * w, a[i]]), ...ks.map((k, i) => [k * w, d - a[(i + 3) % 7]]).reverse()]; p.slab('slab', R, h - 2.5, h).top(1, 2.5, w - 1, d - 2.5, h);
      for (const u of [w * 0.14, w * 0.86]) p.tube('legs', [[u, 6, h - 2.5], [u, 4, 1.2], [u, d - 4, 1.2], [u, d - 6, h - 2.5]], 1.2, 4); } },
  { id: 'table_oval', n: 'Oval dining table', kind: 'Tables', rooms: 'Dining', alias: 'elliptical rounded', base: 'dining4',
    sizes: [['For 6', 78, 42, 30], ['For 8', 96, 48, 30]], colors: { top: 'oak', legs: 'oak' },
    looks: [['Travertine', { top: 'travertine', legs: 'travertine' }], ['Black', { top: 'black wood', legs: 'black wood' }]],
    make(p, w, d, h) { disc(p, 'top', w, d, h - 1.5, h); for (const u of [w * 0.28, w * 0.72]) p.turn('legs', u, d / 2, [[d * 0.14, 0], [d * 0.11, h - 1.5]], { n: 12 }); } },
  { id: 'table_bistro', n: 'Square bistro table', kind: 'Tables', rooms: 'Dining,Kitchen', alias: 'cafe small two person', base: 'dining4',
    sizes: [['For 2', 28, 28, 30], ['Counter', 30, 30, 36]], colors: { top: 'marble', base: 'iron' },
    looks: [['Oak on black', { top: 'oak', base: 'black' }], ['Zinc on brass', { top: 'steel', base: 'brass' }]],
    make(p, w, d, h) { slabTop(p, 'top', w, d, h, 1.2, 0.8); p.cyl('base', w / 2, d / 2, 1.5, h - 1.2, 1.3).bar('base', [3, 3, 0.8], [w - 3, d - 3, 0.8], 0.8, 0.8, 4).bar('base', [w - 3, 3, 0.8], [3, d - 3, 0.8], 0.8, 0.8, 4).cyl('base', w / 2, d / 2, 0.5, 3, 2.5, 1.3); } },
  { id: 'table_coffee_drum', n: 'Round drum coffee table', kind: 'Tables', rooms: 'Living', alias: 'circular cylinder fluted', base: 'block',
    sizes: [['36 in', 36, 36, 16], ['28 in', 28, 28, 18]], colors: { body: 'oak' },
    looks: [['Black', { body: 'black wood' }], ['Concrete', { body: 'concrete' }], ['Travertine', { body: 'travertine' }]],
    make(p, w, d, h) { const R = ring(w / 2, d / 2, w / 2, d / 2, 18), I = ring(w / 2, d / 2, w / 2 - 1.2, d / 2 - 1.2, 18); p.slab('body', I, 0, h - 1.5).slab('body', R, h - 1.5, h).topRing(R, h); for (let i = 0; i < 18; i++) p.bar('body', [I[i][0], I[i][1], 0], [I[i][0], I[i][1], h - 1.5], 0.8, 0.8, 4); } },
  { id: 'table_coffee_nesting', n: 'Nesting coffee tables', kind: 'Tables', rooms: 'Living', alias: 'set of two round stacking', base: 'block',
    sizes: [['Set', 44, 30, 18], ['Small set', 34, 24, 16]], colors: { high: 'marble', low: 'walnut', legs: 'brass' },
    looks: [['Black set', { high: 'black marble', low: 'black wood', legs: 'black' }], ['Oak', { high: 'oak', low: 'light oak', legs: 'white' }]],
    make(p, w, d, h) { const tb = (s, u, v, r, z) => { const R = ring(u, v, r, r, 16); p.slab(s, R, z - 1, z).topRing(R, z); for (let i = 0; i < 3; i++) { const a = 0.5 + i * 2.094; p.cyl('legs', u + Math.cos(a) * r * 0.75, v + Math.sin(a) * r * 0.75, 0, z - 1, 0.6, 0.6, 6); } };
      const r = Math.min(d / 2, w * 0.34), q = Math.min(d * 0.36, w * 0.25); tb('high', r, d / 2, r, h); tb('low', w - q, d - q, q, h * 0.75); } },
  { id: 'table_coffee_stone', n: 'Stone block coffee table', kind: 'Tables', rooms: 'Living', alias: 'plinth monolith marble travertine', base: 'block',
    sizes: [['48 x 28', 48, 28, 14], ['Square', 36, 36, 13]], colors: { stone: 'travertine' },
    looks: [['Marble', { stone: 'marble' }], ['Black marble', { stone: 'black marble' }], ['Concrete', { stone: 'concrete' }]],
    make(p, w, d, h) { p.box('stone', 4, 4, 0, w - 4, d - 4, 4).box('stone', 0, 0, 4, w, d, h, { r: 1.5, soft: 0.5 }).top(0, 0, w, d, h); } },
  { id: 'table_coffee_glass', n: 'Glass and brass coffee table', kind: 'Tables', rooms: 'Living', alias: 'two tier metal frame', base: 'block',
    sizes: [['48 x 24', 48, 24, 17], ['36 x 36', 36, 36, 17]], colors: { glass: 'glass', frame: 'brass' },
    looks: [['Smoked and black', { glass: 'smoked glass', frame: 'black' }], ['Chrome', { glass: 'glass', frame: 'chrome' }]],
    make(p, w, d, h) { p.legs('frame', { inset: 0.8, z: h - 0.5, r: 0.7, taper: 1, square: true }); for (const z of [5, h]) { for (const v of [0, d - 1.2]) p.box('frame', 1.4, v, z - 1.2, w - 1.4, v + 1.2, z - 0.5); for (const u of [0, w - 1.2]) p.box('frame', u, 1.4, z - 1.2, u + 1.2, d - 1.4, z - 0.5); p.box('glass', 0.6, 0.6, z - 0.5, w - 0.6, d - 0.6, z).top(0.6, 0.6, w - 0.6, d - 0.6, z); } } },
  { id: 'table_coffee_lift', n: 'Lift top coffee table', kind: 'Tables', rooms: 'Living', alias: 'storage rising desk work from sofa', base: 'block',
    sizes: [['44 x 24', 44, 24, 19], ['48 x 26', 48, 26, 20]], colors: { body: 'grey', top: 'light oak', arms: 'black' },
    looks: [['White and walnut', { body: 'white wood', top: 'walnut', arms: 'black' }], ['Black', { body: 'black wood', top: 'black wood', arms: 'steel' }]],
    make(p, w, d, h) { p.legs('arms', { inset: 2, z: 4, r: 1, square: true }).box('body', 0, 0, 4, w, d, 13).top(1, 1, w - 1, d * 0.35, 13); for (const u of [3, w - 3]) p.bar('arms', [u, d * 0.3, 13], [u, d * 0.6, h - 1.5], 0.6, 0.6, 4); p.box('top', 0, d * 0.3, h - 1.5, w, d, h).top(0, d * 0.3, w, d, h); } },
  { id: 'table_coffee_wood', n: 'Wood slab coffee table', kind: 'Tables', rooms: 'Living', alias: 'low plank japandi panel legs', base: 'block',
    sizes: [['54 x 24', 54, 24, 15], ['40 x 22', 40, 22, 15]], colors: { wood: 'ash' },
    looks: [['Walnut', { wood: 'walnut' }], ['Black', { wood: 'black wood' }], ['Teak', { wood: 'teak' }]],
    make(p, w, d, h) { slabTop(p, 'wood', w, d, h, 3, 1.5); for (const u of [5, w - 9]) p.box('wood', u, 2, 0, u + 4, d - 2, h - 3, { r: 1 }); } },
  { id: 'table_coffee_basic', n: 'Basic coffee table with shelf', kind: 'Tables', rooms: 'Living', alias: 'cheap flat pack square', base: 'block',
    sizes: [['35 x 22', 35, 22, 18], ['46 x 24', 46, 24, 18]], colors: { top: 'white wood', legs: 'white wood' },
    looks: [['Black brown', { top: 'black wood', legs: 'black wood' }], ['Birch', { top: 'birch', legs: 'birch' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 1.2, z: h - 2, r: 1.2, taper: 1, square: true }); slabTop(p, 'top', w, d, h, 2, 0.2); p.box('top', 1, 1, 5, w - 1, d - 1, 5.8).top(1, 1, w - 1, d - 1, 5.8); } },
  { id: 'table_side_round', n: 'Round side table', kind: 'Tables', rooms: 'Living,Bedroom', alias: 'end lamp accent drink', base: 'block',
    sizes: [['18 in', 18, 18, 22], ['24 in', 24, 24, 24]], colors: { top: 'walnut', base: 'black' },
    looks: [['Marble and brass', { top: 'marble', base: 'brass' }], ['White', { top: 'white', base: 'white' }]],
    make(p, w, d, h) { disc(p, 'top', w, d, h - 1.2, h); p.turn('base', w / 2, d / 2, [[w * 0.36, 0], [w * 0.34, 0.8], [0.9, 1.6], [0.9, h - 1.2]], { sq: d / w }); } },
  { id: 'table_side_c', n: 'C side table', kind: 'Tables', rooms: 'Living,Office,Bedroom', alias: 'sofa arm laptop over couch', base: 'block',
    sizes: [['Standard', 20, 12, 26]], colors: { top: 'oak', frame: 'black' },
    looks: [['White', { top: 'white wood', frame: 'white' }], ['Walnut and brass', { top: 'walnut', frame: 'brass' }]],
    make(p, w, d, h) { slabTop(p, 'top', w, d, h, 1, 0.5); for (const v of [1, d - 1]) p.box('frame', 0, v - 0.5, 0, w - 1, v + 0.5, 1).box('frame', 0, v - 0.5, 1, 1, v + 0.5, h - 1); p.box('frame', 0, 1, 0, 1, d - 1, 1).box('frame', 0, 1, h - 2, 1, d - 1, h - 1); } },
  { id: 'table_console', n: 'Console table', kind: 'Tables', rooms: 'Living,Entry,Hall', alias: 'hall entry sofa table narrow', base: 'block',
    sizes: [['48 in', 48, 14, 31], ['60 in', 60, 16, 32], ['36 in', 36, 12, 30]], colors: { top: 'walnut', frame: 'black' },
    looks: [['Oak', { top: 'oak', frame: 'oak' }], ['Marble and brass', { top: 'marble', frame: 'brass' }]],
    make(p, w, d, h) { p.legs('frame', { inset: 1, z: h - 1.2, r: 0.8, taper: 1, square: true }); slabTop(p, 'top', w, d, h, 1.2, 0.2); p.box('top', 1, 1, 7, w - 1, d - 1, 7.8).top(1, 1, w - 1, d - 1, 7.8); } },
  { id: 'media_low', n: 'Media unit', kind: 'Storage', rooms: 'Living', alias: 'tv stand cabinet console entertainment', base: 'block',
    sizes: [['60 in', 60, 16, 20], ['72 in', 72, 18, 20], ['48 in', 48, 16, 20]], colors: { body: 'walnut', doors: 'walnut', legs: 'black' },
    looks: [['White and oak', { body: 'white wood', doors: 'oak', legs: 'oak' }], ['Black', { body: 'black wood', doors: 'black wood', legs: 'black' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 2.5, z: 5, r: 0.9, splay: 1 }); for (const u of [0, w - 1]) p.box('body', u, 0, 5, u + 1, d, h - 1); p.box('body', 0, 0, 5, w, d, 6).box('body', 1, 0, 6, w - 1, 0.5, h - 1); slabTop(p, 'body', w, d, h, 1, 0.2);
      for (const [a, b] of [[1, w * 0.3], [w * 0.7, w - 1]]) p.box('doors', a, d - 1, 6, b, d, h - 1).box('legs', (a + b) / 2 - 2, d - 0.2, h - 4, (a + b) / 2 + 2, d, h - 3.4); p.box('body', w * 0.3, 0.5, 6, w * 0.7, d - 1, 11).top(w * 0.3, 1, w * 0.7, d - 1, 11); } },
  { id: 'sideboard_slat', n: 'Sideboard', kind: 'Storage', rooms: 'Living,Dining', alias: 'credenza buffet cabinet', base: 'block',
    sizes: [['64 in', 64, 18, 30], ['80 in', 80, 19, 31], ['48 in', 48, 17, 32]], colors: { body: 'oak', legs: 'oak', knobs: 'brass' },
    looks: [['Walnut', { body: 'walnut', legs: 'black', knobs: 'brass' }], ['Sage', { body: 'sage', legs: 'oak', knobs: 'brass' }]],
    make(p, w, d, h) { p.legs('legs', { inset: 3, z: 7, r: 1.2, splay: 1, taper: 0.6 }).box('body', 0, 0, 7, w, d - 1, h).top(0, 0, w, d - 1, h); const n = count(w, 18), k = w / n; for (let i = 0; i < n; i++) p.box('body', i * k + 0.2, d - 1, 7.5, (i + 1) * k - 0.2, d - 0.4, h - 0.5).cyl('knobs', (i + 0.5) * k + (i % 2 ? -1 : 1) * k * 0.35, d - 0.5, h - 11, h - 8, 0.45, 0.45, 8); } },
  { id: 'bookcase_basic', n: 'Bookcase', kind: 'Storage', rooms: 'Living,Office,Bedroom,Kids', alias: 'shelves bookshelf flat pack', base: 'block',
    sizes: [['Tall', 31, 11, 80], ['Wide', 31, 15, 58], ['Low', 31, 11, 42]], colors: { body: 'white wood' },
    looks: [['Birch', { body: 'birch' }], ['Black brown', { body: 'black wood' }], ['Oak', { body: 'oak' }]],
    make(p, w, d, h) { for (const u of [0, w - 0.8]) p.box('body', u, 0, 0, u + 0.8, d, h); p.box('body', 0.8, 0, 0, w - 0.8, 0.3, h); const n = count(h, 14), zs = Array.from({ length: n + 1 }, (_, i) => 2.8 + (i * (h - 2.8)) / n); shelves(p, 'body', w, d, zs, 0.8, w - 0.8); } },
  { id: 'bookcase_ladder', n: 'Ladder shelf', kind: 'Storage', rooms: 'Living,Office,Bath', alias: 'leaning bookcase display', base: 'block',
    sizes: [['Standard', 26, 17, 72], ['Wide', 36, 18, 76]], colors: { frame: 'black', shelves: 'walnut' },
    looks: [['Oak', { frame: 'oak', shelves: 'oak' }], ['White', { frame: 'white', shelves: 'birch' }]],
    make(p, w, d, h) { for (const u of [0.8, w - 0.8]) p.bar('frame', [u, d - 1, 0], [u, 1.5, h - 1], 0.8, 0.8, 4).bar('frame', [u, 1, 0], [u, 1, h], 0.8, 0.8, 4); for (let i = 0; i < 5; i++) { const z = 8 + (i * (h - 14)) / 4, v = d - (d - 3) * (z / h) - 0.5; p.box('shelves', 1.5, 0.5, z - 0.8, w - 1.5, v, z).top(1.5, 0.5, w - 1.5, v, z); } } },
  { id: 'bookcase_metal', n: 'Open metal shelving', kind: 'Storage', rooms: 'Living,Office,Garage', alias: 'industrial etagere rack', base: 'block',
    sizes: [['36 wide', 36, 14, 72], ['48 wide', 48, 16, 76], ['Low', 48, 14, 40]], colors: { frame: 'black', shelves: 'oak' },
    looks: [['Brass and glass', { frame: 'brass', shelves: 'smoked glass' }], ['Steel', { frame: 'steel', shelves: 'steel' }]],
    make(p, w, d, h) { p.legs('frame', { inset: 0.6, z: h, r: 0.6, taper: 1, square: true }); const n = count(h, 17), zs = Array.from({ length: n }, (_, i) => 5 + (i * (h - 5)) / Math.max(1, n - 1)); shelves(p, 'shelves', w, d, zs, 0.3, w - 0.3); for (const u of [0.6, w - 0.6]) p.bar('frame', [u, 0.6, 5], [u, 0.6 + (d - 1.2), h * 0.4], 0.25); } },
  { id: 'cabinet_glass', n: 'Glass front cabinet', kind: 'Storage', rooms: 'Living,Dining', alias: 'vitrine display china hutch curio', base: 'block',
    sizes: [['Standard', 36, 16, 72], ['Narrow', 24, 15, 64]], colors: { body: 'sage', glass: 'glass', knobs: 'brass' },
    looks: [['Black', { body: 'black wood', glass: 'smoked glass', knobs: 'brass' }], ['White', { body: 'white wood', glass: 'glass', knobs: 'black' }]],
    make(p, w, d, h) { p.legs('body', { inset: 1.5, z: 6, r: 1.2, square: true }).box('body', 0, 0, 6, w, d - 1, 8); for (const u of [0, w - 1]) p.box('body', u, 0, 8, u + 1, d - 1, h - 2); p.box('body', 1, 0, 8, w - 1, 0.5, h - 2).box('body', 0, 0, h - 2, w, d, h).top(0, 0, w, d, h);
      shelves(p, 'body', w, d - 2, [h * 0.34, h * 0.55, h * 0.76], 1, w - 1); for (const [a, b] of [[0, w / 2 - 0.2], [w / 2 + 0.2, w]]) { for (const u of [a, b - 1.5]) p.box('body', u, d - 1, 8, u + 1.5, d, h - 2); for (const z of [8, h * 0.55, h - 3.5]) p.box('body', a + 1.5, d - 1, z, b - 1.5, d, z + 1.5); p.box('glass', a + 1.5, d - 0.7, 9.5, b - 1.5, d - 0.4, h - 3.5); } for (const u of [w / 2 - 1.2, w / 2 + 1.2]) p.cyl('knobs', u, d - 0.4, h * 0.45, h * 0.49, 0.4, 0.4, 6); } },
  { id: 'cart_bar', n: 'Bar cart', kind: 'Storage', rooms: 'Living,Dining', alias: 'drinks trolley serving', base: 'block',
    sizes: [['Standard', 32, 18, 33], ['Small', 26, 16, 31]], colors: { frame: 'brass', shelves: 'glass', wheels: 'black' },
    looks: [['Black and wood', { frame: 'black', shelves: 'walnut', wheels: 'black' }], ['Chrome and mirror', { frame: 'chrome', shelves: 'mirror', wheels: 'grey' }]],
    make(p, w, d, h) { for (const u of [1.5, w - 1.5]) for (const v of [1.5, d - 1.5]) { p.bar('wheels', [u - 0.6, v, 1.5], [u + 0.6, v, 1.5], 1.5, 1.5, 10).bar('frame', [u, v, 2.5], [u, v, h - 1], 0.6); }
      shelves(p, 'shelves', w, d, [9, h - 4], 1, w - 1); for (const v of [1.5, d - 1.5]) p.bar('frame', [1.5, v, h - 1], [w - 1.5, v, h - 1], 0.6); p.bar('frame', [1.5, 1.5, h - 1], [1.5, d - 1.5, h - 1], 0.6); } },
  { id: 'cabinet_two_door', n: 'Storage cabinet', kind: 'Storage', rooms: 'Living,Office,Dining,Entry', alias: 'cupboard two door sideboard small', base: 'block',
    sizes: [['Standard', 32, 16, 36], ['Tall', 32, 16, 68]], colors: { body: 'white wood', doors: 'cane', handles: 'black' },
    looks: [['Oak and cane', { body: 'oak', doors: 'cane', handles: 'brass' }], ['Navy', { body: 'navy', doors: 'navy', handles: 'brass' }]],
    make(p, w, d, h) { p.box('body', 1, 1, 0, w - 1, d - 2, 3).box('body', 0, 0, 3, w, d - 1, h - 1); slabTop(p, 'body', w, d, h, 1, 0.3); for (const [a, b, k] of [[0.5, w / 2 - 0.2, 1], [w / 2 + 0.2, w - 0.5, 0]]) { p.box('body', a, d - 1, 3.5, b, d - 0.5, h - 1.5).box('doors', a + 2, d - 0.5, 5.5, b - 2, d - 0.3, h - 3.5); const u = k ? b - 1.4 : a + 0.6; p.box('handles', u, d - 0.5, h * 0.5, u + 0.8, d, h * 0.66); } } },
  { id: 'tv_stand', n: 'TV on a stand', kind: 'Electronics', rooms: 'Living,Bedroom', alias: 'television flat screen monitor', base: 'block', sits: 'any',
    sizes: [['55 in', 49, 10, 31], ['65 in', 57, 11, 36], ['43 in', 38, 8, 24], ['75 in', 66, 13, 41]], colors: { frame: 'black', screen: 'screen', stand: 'black' },
    looks: [['Silver', { frame: 'aluminum', screen: 'screen', stand: 'aluminum' }]],
    make(p, w, d, h) { p.box('stand', w * 0.3, 0, 0, w * 0.7, d, 0.6, { r: 1 }).box('stand', w / 2 - 2, d / 2 - 1.6, 0.6, w / 2 + 2, d / 2 - 0.6, 5).box('frame', 0, d / 2 - 0.8, 3, w, d / 2 + 0.6, h).box('screen', 0.5, d / 2 + 0.6, 3.8, w - 0.5, d / 2 + 0.8, h - 0.5); } },
  { id: 'tv_wall', n: 'TV on the wall', kind: 'Electronics', rooms: 'Living,Bedroom,Office', alias: 'television mounted flat screen hung', base: 'block', sits: 'wall', z: 34,
    sizes: [['65 in', 57, 2, 33], ['55 in', 49, 2, 28], ['75 in', 66, 2, 38], ['85 in', 75, 2, 43]], colors: { frame: 'black', screen: 'screen' },
    looks: [['White frame', { frame: 'white', screen: 'screen' }], ['Wood frame', { frame: 'oak', screen: 'screen' }]],
    make(p, w, d, h) { p.box('frame', 0, 0, 0, w, d - 0.3, h).box('screen', 0.6, d - 0.3, 0.6, w - 0.6, d, h - 0.6); } },
  { id: 'speaker_floor', n: 'Floor speaker', kind: 'Electronics', rooms: 'Living,Media', alias: 'tower loudspeaker hifi surround', base: 'block',
    sizes: [['Tower', 9, 13, 40], ['Slim', 7, 9, 36]], colors: { cabinet: 'walnut', cones: 'charcoal', base: 'black' },
    looks: [['Black', { cabinet: 'black wood', cones: 'grey', base: 'black' }], ['White', { cabinet: 'white', cones: 'black', base: 'aluminum' }]],
    make(p, w, d, h) { p.box('base', 0, 0, 0, w, d, 1.2, { r: 0.5 }).box('cabinet', 0.5, 0.5, 1.2, w - 0.5, d - 1.2, h, { r: 1 }).top(1, 1, w - 1, d - 2, h); const c = (z, r) => p.bar('cones', [w / 2, d - 1.3, z], [w / 2, d - 0.6, z], r, r, 12).bar('base', [w / 2, d - 0.6, z], [w / 2, d - 0.3, z], r * 0.35, r * 0.2, 8); c(h - 4, w * 0.16); c(h - 11, w * 0.34); c(h - 19, w * 0.34); } },
  { id: 'player_record', n: 'Record player', kind: 'Electronics', rooms: 'Living,Office,Bedroom', alias: 'turntable vinyl deck hifi', base: 'block', sits: 'top',
    sizes: [['Deck', 17, 14, 6]], colors: { plinth: 'walnut', record: 'black', arm: 'chrome', label: 'red' },
    looks: [['Black', { plinth: 'black wood', record: 'black', arm: 'chrome', label: 'mustard' }], ['White', { plinth: 'white', record: 'black', arm: 'aluminum', label: 'blue' }]],
    make(p, w, d, h) { const u = w * 0.42, r = Math.min(w * 0.38, d * 0.44); for (const a of [1.5, w - 1.5]) for (const b of [1.5, d - 1.5]) p.cyl('arm', a, b, 0, h * 0.18, 0.8, 0.8, 8); p.box('plinth', 0, 0, h * 0.18, w, d, h * 0.65, { r: 0.6 }).cyl('record', u, d / 2, h * 0.65, h * 0.8, r, r, 14).cyl('label', u, d / 2, h * 0.8, h * 0.84, r * 0.35, r * 0.35, 12).cyl('arm', w - 2.5, 3, h * 0.65, h * 0.92, 1, 1, 8).bar('arm', [w - 2.5, 3, h * 0.92], [u + r * 0.75, d * 0.68, h * 0.9], 0.25); } },
  { id: 'screen_projector', n: 'Projector screen', kind: 'Electronics', rooms: 'Living,Media,Basement', alias: 'home cinema theater pull down', base: 'block', sits: 'wall', z: 30,
    sizes: [['100 in', 92, 4, 57], ['120 in', 110, 4, 67], ['84 in', 78, 4, 49]], colors: { case: 'white', surface: 'white', border: 'black' },
    looks: [['Black case', { case: 'black', surface: 'light grey', border: 'black' }]],
    make(p, w, d, h) { p.box('case', 0, 0, h - 3.5, w, d, h, { r: 1 }).box('border', 2, 1.5, 1, w - 2, 2, h - 3.5).box('surface', 4, 2, 3, w - 4, 2.3, h - 6).box('case', 1.5, 1, 0, w - 1.5, 2.6, 1.2); } },
];
