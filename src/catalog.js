// Real-scale residential blocks. Sizes in inches (typical catalogue sizes).
// Local frame: width along x, depth along y, back = top edge, front = bottom edge (rot 0).
// rot 1..3 turn the piece 90 degrees clockwise each. Zones hang off a side and use a rule
// from rules.js. reach: 'each' = that side must be reachable, 'any' = one of them, 'none'.
import { RULES, cellsFor } from './rules.js';
import { SYMBOLS } from './symbolset.js';
import { goodOf } from './goods.js';

export const CATALOG = {
  bed_queen: { name: 'Queen bed', group: 'Sleep', w: 60, d: 80, h: 24, tag: 'bed',
    zones: [{ side: 'left', rule: 'bedSide', reach: 'each' }, { side: 'right', rule: 'bedSide', reach: 'each' }, { side: 'front', rule: 'bedFoot', reach: 'none' }] },
  bed_twin: { name: 'Twin bed', group: 'Sleep', w: 39, d: 75, h: 24, tag: 'bed',
    zones: [{ side: 'right', rule: 'bedSide', reach: 'each' }, { side: 'front', rule: 'bedFoot', reach: 'none' }] },
  wardrobe: { name: 'Wardrobe', group: 'Sleep', w: 48, d: 24, h: 84, tag: 'storage',
    zones: [{ side: 'front', rule: 'storageFront', reach: 'any' }] },
  desk: { name: 'Desk', group: 'Sleep', w: 48, d: 24, h: 30, tag: 'desk',
    zones: [{ side: 'front', rule: 'deskFront', reach: 'any' }] },

  toilet: { name: 'Toilet', group: 'Bath', w: 20, d: 28, h: 30, tag: 'toilet', wet: true,
    zones: [{ side: 'front', rule: 'wcFront', reach: 'any' }, { side: 'left', rule: 'wcSide', reach: 'none' }, { side: 'right', rule: 'wcSide', reach: 'none' }] },
  vanity: { name: 'Vanity', group: 'Bath', w: 30, d: 21, h: 34, tag: 'vanity', wet: true,
    zones: [{ side: 'front', rule: 'lavFront', reach: 'any' }] },
  shower: { name: 'Shower', group: 'Bath', w: 36, d: 36, h: 80, tag: 'shower', wet: true,
    zones: [{ side: 'front', rule: 'showerFront', reach: 'any' }] },
  tub: { name: 'Bathtub', group: 'Bath', w: 60, d: 30, h: 20, tag: 'tub', wet: true,
    zones: [{ side: 'front', rule: 'tubFront', reach: 'any' }] },

  kitchen_run: { name: 'Kitchen counter 8 ft', group: 'Kitchen', w: 96, d: 24, h: 36, tag: 'kitchen', wet: true,
    zones: [{ side: 'front', rule: 'counterFront', reach: 'any' }] },
  fridge: { name: 'Fridge', group: 'Kitchen', w: 36, d: 30, h: 70, tag: 'kitchen',
    zones: [{ side: 'front', rule: 'fridgeFront', reach: 'any' }] },
  dining4: { name: 'Dining table for 4', group: 'Kitchen', w: 60, d: 36, h: 30, tag: 'dining',
    zones: [{ side: 'front', rule: 'tableChairs', reach: 'any' }, { side: 'back', rule: 'tableChairs', reach: 'any' }] },

  sofa: { name: 'Sofa', group: 'Living', w: 84, d: 36, h: 32, tag: 'sofa', seating: true,
    zones: [{ side: 'front', rule: 'sofaFront', reach: 'any' }] },
  armchair: { name: 'Armchair', group: 'Living', w: 32, d: 34, h: 32, tag: 'sofa', seating: true,
    zones: [{ side: 'front', rule: 'sofaFront', reach: 'any' }] },

  // any size, any name: equipment, a vehicle, a bench, a machine, a pallet rack; 0 high = a mark on the floor (a court, a
  // parking bay, a rug), which a person can walk over and other pieces can stand on
  block: { name: 'Your own piece', group: 'Any size', w: 60, d: 30, h: 30, tag: 'custom', zones: [] },
};

// a bed resized to another standard width goes by that size's name (US mattress widths: full 54, queen 60, king 76 in)
const bedName = (w) => (w >= 72 ? 'King bed' : w >= 57 ? 'Queen bed' : 'Full bed');

// Footprint and zones of a placed piece, in grid cells.
export function place(f) {
  const base = CATALOG[f.type], good = goodOf(f.sym), art = SYMBOLS[f.sym]?.base === f.type ? SYMBOLS[f.sym] : null, W0 = f.w ?? base.w;      // sym: its detailed symbol, if this Stroom knows it
  const size = good ? good.n : art && W0 === art.w ? art.name : f.type === 'bed_queen' && f.w != null ? bedName(f.w) : base.name;
  const def = f.name || f.h != null || size !== base.name ? { ...base, name: f.name || size, h: f.h ?? (good ? good.sizes[0][3] : base.h) } : base;
  // a piece can be resized (f.w, f.d in inches) and mirrored (f.flip: its own left and right swap)
  const Win = f.w ?? def.w, Din = f.d ?? def.d;
  const Wc = cellsFor(Win), Dc = cellsFor(Din), r = ((f.rot % 4) + 4) % 4;
  const T0 = (px, py) => r === 0 ? [px, py] : r === 1 ? [Dc - py, px] : r === 2 ? [Wc - px, Dc - py] : [py, Wc - px];
  const T = f.flip ? (px, py) => T0(Wc - px, py) : T0;
  // a piece may stand anywhere (f.x, f.y); the checks work on 6 in cells, so they take the cells its true size lies best on (within 3 in). On whole
  // cells those are the cells it always had, and a piece standing on a wall's face never gets one from beyond the wall's middle.
  const tw = Win / 6, td = Din / 6, [ax, ay, nx, ny] = r % 2 ? [td, tw, Dc, Wc] : [tw, td, Wc, Dc];
  const gx0 = Math.round(f.x + (ax - nx) / 2), gy0 = Math.round(f.y + (ay - ny) / 2);
  const toWorld = (x, y, w, h) => {
    const [px, py] = T(x, y), [qx, qy] = T(x + w, y + h);
    return { x: gx0 + Math.min(px, qx), y: gy0 + Math.min(py, qy), w: Math.abs(qx - px), h: Math.abs(qy - py) };
  };
  const local = (side, dep) => side === 'front' ? [0, Dc, Wc, dep] : side === 'back' ? [0, -dep, Wc, dep]
    : side === 'left' ? [-dep, 0, dep, Dc] : [Wc, 0, dep, Dc];
  const fp = toWorld(0, 0, Wc, Dc);
  const zones = def.zones.map((z) => {
    const rule = RULES[z.rule], hc = cellsFor(rule.hard), sc = cellsFor(rule.soft);
    return { side: z.side, rule: z.rule, reach: z.reach, hardIn: rule.hard, softIn: rule.soft,
      hard: hc > 0 ? toWorld(...local(z.side, hc)) : null,
      soft: sc > hc ? toWorld(...local(z.side, sc)) : null };
  });
  // a grown tree stands on its trunk: what it may not stand on, or in, is judged there, not under its crown
  const foot = f.grown ? { x: Math.floor(fp.x + fp.w / 2 - 0.5), y: Math.floor(fp.y + fp.h / 2 - 0.5), w: 2, h: 2 } : null;
  // true-size drawing rectangle (inches -> cells), anchored like the footprint
  const draw = { x: f.x, y: f.y, w: ax, h: ay };
  const stands = f.grown ? { x: f.x + ax / 2 - 1, y: f.y + ay / 2 - 1, w: 2, h: 2 } : draw;      // what of it stands on the floor, in true size: walls are solid to this
  // a bed knows where the sleeper's face is when sitting up, and which way they look
  let face = null;
  if (def.tag === 'bed') {
    const [fx, fy] = T(Wc / 2, 3), [ox, oy] = T(0, 0), [gx, gy] = T(0, 1);
    face = { x: f.x + fx, y: f.y + fy, gx: gx - ox, gy: gy - oy };
  }
  return { def, art: good ? ['good', { id: f.sym, h: def.h, look: f.look }] : art ? art.art : null, fp, foot, zones, flat: def.h === 0 || (!!good && def.h <= 1), draw, stands, rot: r, face, win: Win, din: Din, flip: !!f.flip, whole: Number.isInteger(f.x) && Number.isInteger(f.y), cx: fp.x + fp.w / 2, cy: fp.y + fp.h / 2 };
}
