// grounds.js: what the drafting glass is tried on. Every one is real: Stroom's drawings, the student's NAIP aerial photographs (USDA, public
// domain) and renders of SEDIMENT. Only the grid of squares is a test pattern, and it is called that.
import { Ground } from '../scene/backgrounds.js';
export const GROUNDS = [['plan', 'Dense plan, SEDIMENT level 8'], ['paper', 'Blank paper'], ['diagram', 'Coloured diagram of the same level'], ['aerial', 'Aerial photo, N High St, Columbus'], ['aerial2', 'Aerial photo, Over-the-Rhine'], ['render', 'Render, day'], ['night', 'Render, night'], ['dark', 'Dark drawing'], ['checker', 'Squares (test pattern)'], ['image', 'Your own image…']];
const FILES = { aerial: 'aerial-nhigh.jpg', aerial2: 'aerial-otr.jpg', render: 'render-corner-day.jpg', night: 'render-poplar-night.jpg' }, kept = {};
const load = (k) => (kept[k] ||= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL(`../media/${FILES[k]}`, import.meta.url); }));
const USE = { Bedroom: '#f2b441', Bath: '#3f8fc4', Closet: '#b7c7a3', Terrace: '#4f9d69', Hall: '#e2664c', Circulation: '#e2664c' }, REST = ['#e2664c', '#7c9fb0', '#d99a6c', '#5d8a7a'];
// the level coloured by the use the engine gives each room, under its own ink
async function diagram(ed) {
  const b = ed.bounds(), was = { view: ed.view, W: ed.W, H: ed.H, mode: ed.mode, dark: ed.dark }, s = 5.2; ed.mode = 'plan'; ed.dark = false; ed.W = Math.round((b[2] - b[0]) * s); ed.H = Math.round((b[3] - b[1]) * s); ed.view = { scale: s, ox: -b[0] * s, oy: -b[1] * s }; ed.plateNow(); const P = ed.plateAt, d = ed.dpr, c = document.createElement('canvas'); c.width = ed.plate.width; c.height = ed.plate.height; const g = c.getContext('2d'); g.fillStyle = '#f7f6f2'; g.fillRect(0, 0, c.width, c.height);
  const A = ed.A, X = (i) => (P.ox + P.m + (i + (A.ox || 0)) * s) * d, Yy = (j) => (P.oy + P.m + (j + (A.oy || 0)) * s) * d; A.rooms.forEach((r, n) => { if (r.open) return; g.fillStyle = USE[r.tag] || Object.entries(USE).find(([k]) => (r.name || '').includes(k))?.[1] || REST[n % REST.length]; for (const q of r.cells) g.fillRect(Math.floor(X(q % A.W)), Math.floor(Yy(Math.floor(q / A.W))), Math.ceil(s * d) + 1, Math.ceil(s * d) + 1); });
  g.globalCompositeOperation = 'multiply'; g.drawImage(ed.plate, 0, 0); Object.assign(ed, was); ed.stale = true; return c;
}
export class RealGround extends Ground {
  async show(kind, im = null) {
    if (kind === 'paper') { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = '#ecebe8'; g.fillRect(0, 0, 4, 4); await super.show('image', c); this.was = kind; return; }
    if (FILES[kind]) { await super.show('image', await load(kind)); this.was = kind; return; }
    if (kind === 'diagram') { if (!this.ed) await super.show('plan'); this.dia ||= await diagram(this.ed); await super.show('image', this.dia); this.was = kind; this.zoom = 1; return; }
    await super.show(kind, im); this.was = kind;
  }
  get canvas() { return super.canvas; }
}
