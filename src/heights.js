// heights.js: the heights of the buildings around a site, as far as they can be believed. A county works out a roof height from a survey flown over the town, and where a tree
// hangs over a house it may be the tree that was measured: a two-storey house 88 ft high. Such a height is not used. The building is drawn as high as the ones like it nearby, as an
// assumed height (dashed, see-through), with the county's own number kept in `said` and shown on hover. Nothing in the site's data is changed: this only reads it.
// It speaks of houses, garages and other small buildings only. A large building may well be taller than the storeys somebody counted for it, so its height is left as it is.
import { RULES } from './rules.js';

const HOUSE = new Set(['house', 'detached', 'semidetached_house', 'terrace', 'residential', 'bungalow', 'farm']), SHED = new Set(['garage', 'garages', 'shed', 'carport']);
const KNOWN = new Set(['measured', 'estimated', 'tagged']);
const middle = (L) => { const s = [...L].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const within = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

// data: a site (stroom.site/1) -> Map(id -> { height_m, height }) of the buildings whose height is not believed
export function doubted(data) {
  const R = RULES.nearHeight, out = new Map(), L = [];
  for (const b of data.buildings || []) {
    if (!(b.height_m > 0) || !KNOWN.has(b.height?.basis)) continue; const t = b.osm || {}, kind = t.building || '', n = Math.round(+t['building:levels']) || null;
    const mid = b.outline.reduce((a, p) => [a[0] + p[0] / b.outline.length, a[1] + p[1] / b.outline.length], [0, 0]), on = [data.lot, ...(data.parcels || [])].find((p) => p?.outline && within(mid, p.outline));
    const house = HOUSE.has(kind) || (['', 'yes'].includes(kind) && /(single|two|three) family/i.test(on?.use || '')), shed = SHED.has(kind) || (house && !n && !HOUSE.has(kind) && b.area_m2 < R.hut), small = b.area_m2 < R.small && !n && ['', 'yes'].includes(kind);
    if (house || shed || small) L.push({ b, n, what: shed ? 'garage' : house ? 'house' : 'small building' });
  }
  const roof = (q) => (q.what === 'garage' ? R.garage : (q.n || R.storeys) * R.storey + R.roof), all = L.filter((q) => q.what !== 'garage').map((q) => q.b.height_m), usual = all.length ? middle(all) : 0;
  // with nothing said about it but that it is small, a building is only doubted where the ones around it are low too: small and tall is common in a town centre
  for (const q of L) {
    const most = q.what === 'small building' ? Math.max(roof(q), usual * R.above) : roof(q); if (q.b.height_m <= most) continue;
    const same = L.filter((k) => k !== q && (k.what === 'garage') === (q.what === 'garage') && k.b.height_m <= roof(k) && (q.n ? k.n === q.n : true)).map((k) => k.b.height_m), h = same.length >= 3 ? middle(same) : q.what === 'garage' ? R.storey : (q.n || 2) * R.storey;
    const ft = (m) => `${Math.round(m / 0.3048)} ft`, what = `${q.what === 'garage' ? 'a garage or a shed' : q.what === 'house' ? 'a house' : 'a building this small'}${q.n ? ` of ${q.n} storey${q.n > 1 ? 's' : ''}` : ''}`;
    out.set(q.b.id, { height_m: Math.round(h * 100) / 100, height: { basis: 'assumed', said: q.b.height_m, was: q.b.height.basis, note: `${ft(q.b.height_m)} on the map is too high for ${what}, perhaps a tree over the roof; drawn ${ft(h)} high, ${same.length >= 3 ? `the middle of ${same.length} like it nearby` : q.what === 'garage' ? 'one storey' : `${q.n || 2} storeys`}` } });
  }
  return out;
}
