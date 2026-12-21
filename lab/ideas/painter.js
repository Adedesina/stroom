// painter.js (ideas): the Studio's own painter, unchanged, with two additions. It can leave the room names out, so the page can place them
// where they fit, and it tells the page the shape of each room. It also passes the drawing on to a second painter, which draws for the lens.
import '../studio/painter.js';
const P = OffscreenCanvasRenderingContext2D.prototype, write = P.fillText;
let mute = false, words = new Set(), next = null;
P.fillText = function (t, ...a) { if (!mute || !(words.has(t) || /^[\d,]+ SF$/.test(t))) write.call(this, t, ...a); };
const hear = ({ data: m }) => {
  if (m.k === 'mute') mute = m.on;
  if (m.k === 'next') next = m.port;
  if (m.k === 'port') m.port.addEventListener('message', hear);
  if (m.k === 'base') next?.postMessage(m);
  if (m.k !== 'solved') return;
  next?.postMessage(m);
  words = new Set(); for (const r of m.A.rooms) { const w = (r.name || '').split(' '); for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= w.length; j++) words.add(w.slice(i, j).join(' ')); }
  if (!next) return;      // the lens has no use for the rooms
  const { W, ox, oy } = m.A;
  postMessage({ k: 'rooms', rooms: m.A.rooms.map((r) => ({ id: r.id, name: r.name, area: r.area, box: [r.minI + ox, r.minJ + oy, r.maxI + ox + 1, r.maxJ + oy + 1], cells: r.cells.map((c) => [(c % W) + ox, ((c / W) | 0) + oy]) })) });
};
addEventListener('message', hear);
