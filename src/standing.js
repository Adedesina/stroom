// standing.js: what stands over and under what (2026-12-24). The app says it once, whoever has to know asks here: the trees (trees.js), soft edges (softedge.js).
// { cur, slabs, roof, levels: [{ st, elev, height, clear, slab, geo, stairs, furn }] }, inches and plan cells; null: one level that was never stacked
let tell = () => null;
export const stackIs = (fn) => { tell = fn; };
export const stackNow = () => tell();
// the site as it is drawn: { key, lot: { P }, parcels, roads } in plan cells of the ground floor, or null; ground.js asks
let land = () => null;
export const siteIs = (fn) => { land = fn; };
export const siteNow = () => land();
