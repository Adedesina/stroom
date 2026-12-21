// cursors.js: the pointer itself. It is a real system cursor with a picture of ours, never an element that chases the mouse: the computer
// moves it, so it cannot lag. What belongs to the drawing (the brackets) is drawn on the drawing instead.
const S = 32, C = 16;
const DRAW = {
  // a fine cross with an open middle, for empty floor and for drawing walls
  cross(g) { for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { g.moveTo(C + x * 5, C + y * 5); g.lineTo(C + x * 13, C + y * 13); } g.stroke(); g.beginPath(); g.arc(C, C, 1.1, 0, 7); g.fill(); },
  // a point, when the brackets already hold the thing
  dot(g) { g.arc(C, C, 3, 0, 7); g.fill(); },
  // four ways to go, while the view or a piece is in the hand
  move(g) { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), p = (x, y) => [C + x * c - y * s, C + x * s + y * c]; g.moveTo(...p(-3.4, -8.2)); g.lineTo(...p(0, -11.6)); g.lineTo(...p(3.4, -8.2)); } g.stroke(); g.beginPath(); g.arc(C, C, 2, 0, 7); g.fill(); },
  // the arrow of the Select tool, for buttons
  arrow(g) { g.save(); g.translate(1, 1); g.scale(1.06, 1.06); g.translate(-5, -2.6); g.fill(new Path2D('M6 3.6 18.4 12.2 12.6 13.3 9.6 18.6z')); g.lineWidth = 1.2; g.stroke(new Path2D('M6 3.6 18.4 12.2 12.6 13.3 9.6 18.6z')); g.restore(); g.beginPath(); },
};
const HOT = { arrow: [2, 2] }, BACK = { cross: 'crosshair', dot: 'pointer', move: 'move', arrow: 'default' };
function picture(k, ink, d) {
  const c = document.createElement('canvas'); c.width = c.height = S * d; const g = c.getContext('2d'); g.scale(d, d); g.strokeStyle = g.fillStyle = ink; g.lineWidth = 1.5; g.lineCap = g.lineJoin = 'round'; g.beginPath(); DRAW[k](g); return c.toDataURL();
}
const kept = new Map();
export function cursor(k, light) {
  const id = k + !!light; if (kept.has(id)) return kept.get(id);
  const ink = light ? '#ffffff' : '#111211', at = (HOT[k] || [C, C]).join(' '), one = `url("${picture(k, ink, 1)}") ${at}, ${BACK[k]}`, two = `image-set(url("${picture(k, ink, 2)}") 2x) ${at}, ${BACK[k]}`;
  const v = CSS.supports('cursor', two) ? two : one; kept.set(id, v); return v;
}
