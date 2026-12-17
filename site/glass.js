// Stroom liquid glass: one reusable component.
// Any element with class "glass" gets a real lens: the page behind it bends at the edge
// (refraction), with a bright rim and light blur. How it works, in order:
//  1. Measure the element (width, height, corner radius).
//  2. Paint a "displacement map" on a canvas: grey = no bend, colour = bend this way.
//     Inside the element, pixels within `bezel` px of the edge are pushed inward along
//     the edge's normal, strongest at the very edge (a convex-lens profile).
//  3. Put the map in an SVG filter (feDisplacementMap) and use it as the element's
//     backdrop-filter. Only Chromium supports that, so other browsers keep the frosted
//     fallback that site.css already gives .glass.
// Tune everything from the CSS variables on :root (--glass-bezel, --glass-strength, ...).

const SUPPORTED = /Chrome\//.test(navigator.userAgent); // Chrome, Edge, Brave, Arc
const NS = 'http://www.w3.org/2000/svg';
let defs = null, counter = 0;

function ensureDefs() {
  if (defs) return defs;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
  svg.style.cssText = 'position:absolute;pointer-events:none';
  defs = document.createElementNS(NS, 'defs'); svg.append(defs);
  document.body.append(svg);
  return defs;
}

const num = (cs, name, fallback) => { const v = parseFloat(cs.getPropertyValue(name)); return Number.isFinite(v) ? v : fallback; };

// Signed distance from inside the rounded rect to its edge (positive = inside), plus outward normal.
function edge(x, y, w, h, r) {
  const cx = Math.min(Math.max(x, r), w - r), cy = Math.min(Math.max(y, r), h - r);
  const dx = x - cx, dy = y - cy, dist = Math.hypot(dx, dy);
  if (dist > 0) return { d: r - dist, nx: dx / dist, ny: dy / dist }; // in a corner
  const l = x, rt = w - x, t = y, b = h - y, m = Math.min(l, rt, t, b);
  if (m === l) return { d: l, nx: -1, ny: 0 };
  if (m === rt) return { d: rt, nx: 1, ny: 0 };
  if (m === t) return { d: t, nx: 0, ny: -1 };
  return { d: b, nx: 0, ny: 1 };
}

function build(el) {
  const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
  if (w < 4 || h < 4) return;
  const cs = getComputedStyle(el), root = getComputedStyle(document.documentElement);
  const r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2);
  const bezel = Math.min(num(root, '--glass-bezel', 14), Math.min(w, h) / 2);
  const strength = num(root, '--glass-strength', 22); // max px the backdrop is shifted
  const blur = num(root, '--glass-blur', 1.5), sat = num(root, '--glass-sat', 1.6);

  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const { d, nx, ny } = edge(x + .5, y + .5, w, h, r);
    let mag = 0;
    if (d < bezel) { const t = Math.max(d, 0) / bezel; mag = Math.sqrt(1 - Math.pow(1 - t, 2)); mag = 1 - mag; } // convex-lens profile: 1 at the rim, 0 at the bezel's inner edge
    const i = (y * w + x) * 4;
    img.data[i] = 128 + 127 * (-nx) * mag;   // bend toward the centre, so the rim shows what is further inside
    img.data[i + 1] = 128 + 127 * (-ny) * mag;
    img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const defsEl = ensureDefs();
  const id = el._glassId || (el._glassId = 'glass-' + (++counter));
  let f = document.getElementById(id);
  if (!f) { f = document.createElementNS(NS, 'filter'); f.id = id; defsEl.append(f); }
  f.setAttribute('color-interpolation-filters', 'sRGB');
  f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', w); f.setAttribute('height', h);
  f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse');
  f.innerHTML = `<feImage href="${cv.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="map" preserveAspectRatio="none"/>`
    + `<feDisplacementMap in="SourceGraphic" in2="map" scale="${strength}" xChannelSelector="R" yChannelSelector="G"/>`;
  const v = `url(#${id}) blur(${blur}px) saturate(${sat})`;
  el.style.backdropFilter = v; el.style.webkitBackdropFilter = v;
  el.classList.add('glass-on');
}

export function glass(el) {
  if (!SUPPORTED || el._glassWatch) return;
  const ro = new ResizeObserver(() => build(el)); ro.observe(el); el._glassWatch = ro;
  build(el);
}
export function glassAll(root = document) { root.querySelectorAll('.glass').forEach(glass); }
