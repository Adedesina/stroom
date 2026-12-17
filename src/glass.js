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

// ?glass=fallback forces the look-alike below, so it can be previewed in Chrome.
const SUPPORTED = /Chrome\//.test(navigator.userAgent) && !/[?&]glass=fallback/.test(location.search); // Chrome, Edge, Brave, Arc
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
  const bezel = Math.min(num(root, '--glass-bezel', 22), Math.min(w, h) * 0.3)  /* never more than 30% of the short side, so small bars keep a clear middle */;
  const strength = num(root, '--glass-strength', 34); // max px the backdrop is shifted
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

// ---- shared look + cursor highlight (injected, so the front page and the planner use one source) ----
const CSS = `
.glass{background-color:rgba(246,245,243,.55);-webkit-backdrop-filter:blur(10px) saturate(1.4);backdrop-filter:blur(10px) saturate(1.4);transition:box-shadow .4s;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.9),inset 0 -1px 0 rgba(255,255,255,.35),inset 1px 0 0 rgba(255,255,255,.5),inset -1px 0 0 rgba(255,255,255,.25),
    /* sun rim: the edge facing the sun glows, the far edge dims (offset along the sun's direction; see setSun) */
    inset calc(var(--sdx,0) * -2.5px) calc(var(--sdy,0) * -2.5px) 0 0 rgba(var(--sun-c,255,205,120),var(--sun-a,0)),
    inset calc(var(--sdx,0) * 2px) calc(var(--sdy,0) * 2px) 0 0 rgba(17,18,17,calc(var(--sun-a,0) * .1)),
    0 10px 30px rgba(0,0,0,.07)}
.glass.glass-on{background-color:rgba(246,245,243,.22)}
.chip.glass{background-color:rgba(246,245,243,.4)}
.glass[data-tint=hard]{background-color:rgba(210,74,58,.17)} /* breaks a rule */
.glass[data-tint=soft]{background-color:rgba(224,162,58,.2)}  /* works, but worse */
.glass{transition:box-shadow .4s,background-color .4s}
.float.insp.glass,.float.tray.glass{background-color:rgba(246,245,243,.62)} /* text-heavy panels stay more opaque */
/* faint light that follows the cursor: a soft white pool under the pointer, only visible within ~170px of it */
.glass{background-image:radial-gradient(170px circle at var(--gx,-999px) var(--gy,-999px),rgba(255,255,255,var(--glass-light,.5)),rgba(255,255,255,0) 70%)}

/* Look-alike for browsers that cannot bend the backdrop (Safari, Firefox): no frost, a clear thin-blur pane with a bright rim,
   a soft inner glow where the glass thickens, a darker lower edge and a diagonal sheen. It does not refract; it reads as glass. */
.glass.glass-fb{background-color:rgba(246,245,243,.28);-webkit-backdrop-filter:blur(3px) saturate(1.8) brightness(1.06);backdrop-filter:blur(3px) saturate(1.8) brightness(1.06);
  background-image:radial-gradient(170px circle at var(--gx,-999px) var(--gy,-999px),rgba(255,255,255,var(--glass-light,.5)),rgba(255,255,255,0) 70%),
    linear-gradient(135deg,rgba(255,255,255,.55) 0%,rgba(255,255,255,.12) 28%,rgba(255,255,255,0) 52%,rgba(255,255,255,.18) 100%);
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.75),inset 0 1px 0 1px rgba(255,255,255,.95),
    inset 0 0 14px 2px rgba(255,255,255,.55),inset 0 -10px 18px -8px rgba(17,18,17,.1),inset 0 0 0 6px rgba(255,255,255,.1),
    inset calc(var(--sdx,0) * -2.5px) calc(var(--sdy,0) * -2.5px) 0 0 rgba(var(--sun-c,255,205,120),var(--sun-a,0)),
    inset calc(var(--sdx,0) * 2px) calc(var(--sdy,0) * 2px) 0 0 rgba(17,18,17,calc(var(--sun-a,0) * .1)),
    0 10px 30px rgba(0,0,0,.08),0 1px 3px rgba(0,0,0,.06)}
.glass.glass-fb[data-tint=hard]{background-color:rgba(210,74,58,.2)}
.glass.glass-fb[data-tint=soft]{background-color:rgba(224,162,58,.22)}
.float.insp.glass-fb,.float.tray.glass-fb{background-color:rgba(246,245,243,.7)}
@media (prefers-reduced-motion:reduce){.glass{background-image:none}}`;
let started = false, tracked = new Set(), raf = 0, px = 0, py = 0;
function start() {
  if (started) return; started = true;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const paint = () => { raf = 0; for (const el of tracked) { if (!el.isConnected) { tracked.delete(el); continue; } const r = el.getBoundingClientRect();
    el.style.setProperty('--gx', (px - r.left) + 'px'); el.style.setProperty('--gy', (py - r.top) + 'px'); } };
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
}

export function glass(el) {
  start(); tracked.add(el);
  if (!SUPPORTED) { el.classList.add('glass-fb'); return; }
  if (el._glassWatch) return;
  const ro = new ResizeObserver(() => build(el)); ro.observe(el); el._glassWatch = ro;
  build(el);
}
export function glassAll(root = document) { root.querySelectorAll('.glass').forEach(glass); }

// The sun lights the glass. dx, dy = unit direction TO the sun in screen space (x right, y down, as sunAt() gives);
// alt = degrees above the horizon. Low sun is amber, high sun is near white. setSun(null) turns the rim off.
export function setSun(sun) {
  const r = document.documentElement.style;
  if (!sun || sun.up === false) { r.setProperty('--sun-a', '0'); return; }
  const warm = Math.max(0, Math.min(1, 1 - (sun.alt ?? 20) / 50));
  r.setProperty('--sdx', sun.dx.toFixed(3)); r.setProperty('--sdy', sun.dy.toFixed(3));
  r.setProperty('--sun-c', `255,${Math.round(245 - 40 * warm)},${Math.round(225 - 105 * warm)}`);
  r.setProperty('--sun-a', (0.55 + 0.35 * (1 - warm)).toFixed(2));
}
