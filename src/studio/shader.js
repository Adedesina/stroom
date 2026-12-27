// shader.js: the drafting glass, on the GPU.
//
// What is physical here, and what is not
//   The edge has a profile (a convex quarter superellipse). Its slope gives the angle of the surface, Snell's law the angle inside, and the
//   depth below it how far the drawing is displaced. The same angle gives Fresnel reflection, and the length of the path gives absorption.
//   The light, the shadow and the bright caustic below are drawn by rule, not traced.
//
// Legibility is a property of the material, not a fog laid over it. Behind ink, luminance is mapped in linear light to a range that the ink is
// known to read on (look.lo .. look.hi), pixel by pixel. With white ink that map is a tint: black lines stay black and sharp, paper turns to smoke. At the ground edge, where nothing is ever written, the drawing keeps its full range.
//
// Cost: only what lies behind the panels is copied (an atlas), once for each change of the drawing. Nothing runs when nothing changes.
const VS = `#version 300 es
in vec2 q; uniform vec2 view; uniform vec4 rect; uniform float pad; out vec2 px;
void main(){ px = rect.xy - pad + q * (rect.zw + 2. * pad); vec2 c = px / view * 2. - 1.; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 px; out vec4 o;
uniform sampler2D src; uniform vec2 atlas, off, ptr, sun; uniform vec4 rect, lim, page;
uniform float dpr, rad, band, depth, bevel, index, mag, shift, disp, frost, efrost, sat, amb, spec, refl, absorb, glow, shadow, caustic, lo, hi, night, live, press, form, busy;
const vec3 Y = vec3(.2126, .7152, .0722);
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r; }
// negative inside. A band is the dial: a ring, with an edge on both sides
float sd(vec2 p, vec2 h, float r){ return band > 0. ? abs(length(p) - (h.x - band)) - band : box(p, h, r); }
vec3 lin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 tap(vec2 p, float l){ return textureLod(src, clamp(p + off, lim.xy, lim.zw) / atlas, l).rgb; }
// a few turns of a golden spiral on the right mip level: smooth, and the same few reads whatever the radius
vec3 see(vec2 p, float b){
  if (b < .6) return tap(p, 0.);
  float l = max(0., log2(b * .72)), w = 0.; vec3 s = vec3(0.);
  for (int i = 0; i < 12; i++) { float f = (float(i) + .5) / 12., a = float(i) * 2.39996, k = exp(-2. * f); s += tap(p + vec2(cos(a), sin(a)) * sqrt(f) * b * 2., l) * k; w += k; }
  return s / w;
}
void main(){
  vec2 h = rect.zw * .5, p = px - rect.xy - h; float small = min(h.x, h.y), r = min(rad, small), d = -sd(p, h, r), cover = clamp(d + .5, 0., 1.);
  vec4 under = vec4(0.);
  if (cover < 1.) {                                                     // the paper around the glass: shadow, and the light the glass gathers
    vec2 fall = -sun * dpr; float a = -sd(p - fall * 7., h, r), b = -sd(p - fall * 1.6, h, r), s1 = 20. * dpr, s2 = 4. * dpr;
    float wide = smoothstep(-s1, s1, a), near = smoothstep(-s2, s2, b), k = shadow * form * (.34 * wide * wide * mix(.62, 1., busy) + .2 * near * near);
    vec2 e0 = vec2(1., 0.); vec2 g = vec2(sd(p + e0.xy, h, r) - sd(p - e0.xy, h, r), sd(p + e0.yx, h, r) - sd(p - e0.yx, h, r)); g /= max(length(g), 1e-4);
    float y = -d / dpr, c = caustic * form * pow(max(dot(g, -sun), 0.), 3.) * exp(-pow((y - 3.4) / 2.6, 2.)) * mix(.22, .8, smoothstep(.05, .5, dot(lin(tap(clamp(px, rect.xy, rect.xy + rect.zw), 6.)), Y)));
    under = vec4(vec3(c), c + k * (1. - c));
    if (cover <= 0.) { o = under; return; }
  }
  float half_ = band > 0. ? band : small, E = max(min(bevel, half_ * .86), 1e-3), ro = band > 0. ? r : min(max(r, E * 1.2), small); vec2 e = vec2(.75, 0.);
  vec2 n = vec2(sd(p + e.xy, h, ro) - sd(p - e.xy, h, ro), sd(p + e.yx, h, ro) - sd(p - e.yx, h, ro)); n /= max(length(n), 1e-4);
  float x = bevel > 0. ? clamp(max(d, .35 * dpr) / E, 0., 1.) : 1., u = 1. - x, u4 = u * u * u * u, q = max(1. - u4, 1e-3);
  float up = sqrt(sqrt(q)), slope = u * u * u / pow(q, .75) * (depth * .6 / E);                // the surface, and how steep it is
  float si = slope / sqrt(1. + slope * slope), ci = 1. / sqrt(1. + slope * slope), t = 1. - smoothstep(0., 1., x);
  float reach = depth * (.4 + .6 * up) * form;
  // body: a weak lens about its own middle and the sideways step of a thick slab, both held to a few pixels so wide panels stay calm
  vec2 m = p * (1. - 1. / (1. + mag)); float ml = length(m), cap = 11. * dpr; m *= cap / (cap + ml); vec2 body = (-m + sun * shift * dpr) * form;
  vec2 v = (px - ptr) / dpr; float near = exp(-dot(v, v) / 2600.); body -= (px - ptr) * .16 * press * near;      // it swells a little under a press
  vec3 c; float b = mix(frost, efrost, smoothstep(.1, .85, t));
  if (u4 > 1e-4) {
    vec3 ix = disp > 0. && x < .9 ? index * vec3(1. - .055 * disp, 1., 1. + .075 * disp) : vec3(index), st = si / ix;
    vec3 ta = (si * sqrt(1. - st * st) - ci * st) / max(ci * sqrt(1. - st * st) + si * st, .05), go = reach * ta;      // tan(angle in - angle inside)
    if (disp > 0. && x < .9 && index > 1.) c = vec3(see(px - n * go.r + body, b).r, see(px - n * go.g + body, b).g, see(px - n * go.b + body, b).b);
    else c = see(px - n * go.g + body, b);
  } else c = see(px + body, b);
  c = lin(c); float wr = 26. * dpr; vec3 around = lin(tap(px, 5.6) * .28 + (tap(px + vec2(wr, 0.), 5.6) + tap(px - vec2(wr, 0.), 5.6) + tap(px + vec2(0., wr), 5.6) + tap(px - vec2(0., wr), 5.6)) * .18); float la = max(dot(around, Y), 1e-3), ch = (max(max(around.r, around.g), around.b) - min(min(around.r, around.g), around.b)) / max(max(max(around.r, around.g), around.b), 1e-3);
  float l = dot(c, Y); c = max(mix(vec3(l), c, 1. + (sat - 1.) * smoothstep(.02, .3, ch)), 0.);      // colour is strengthened only where there is some
  float F = .04 + .96 * pow(1. - ci, 5.);
  if (refl > 0. && t > .02) c = mix(c, lin(see(px + n * (E * 1.3 - d) , max(frost * .35, 1.))), clamp(refl * (F * .8 + .28 * t * t), 0., .85));      // the steep part mirrors what lies outside
  float pale = night > .5 ? .55 * smoothstep(.06, .5, la) : 1.; c *= exp(-absorb * pale * vec3(1.1, .95, .96) * (t * t * .5 + .55 * smoothstep(.6, 1., t)) * (.62 - .62 * dot(n, sun)));      // a longer way through the glass: cool and darker
  // behind ink: from lo to hi, exactly, in linear light
  float ink = smoothstep(0., .55, x); vec3 hue = mix(vec3(1.), around / la, amb * .35 * smoothstep(.02, .3, ch)); hue /= max(max(hue.r, hue.g), hue.b);
  float L0 = lo, L1 = hi; vec3 even;
  if (night > .5) {      // white ink: the glass is tinted, like a lens for the sun, and only as much as the light behind it asks for. Over something dark it is quite clear.
    float T = min(1., L1 / max(la * 1.04, 1e-3)); even = c * T; float y = dot(even, Y) / L1, k = y > .8 ? .8 + .2 * (1. - exp((.8 - y) * 5.)) : y; even = L1 > .99 ? c : even * k / max(y, 1e-4);      // at no tint the body is the drawing itself
    float top = max(max(even.r, even.g), even.b); even = mix(even, vec3(dot(even, Y)), clamp((top - 1.) * 4., 0., 1.)) ;
  } else even = mix(c, vec3(1.), page.a > 0. ? 0. : L0);
  // a panel in the colour of the page (the shelf): what is drawn behind it goes fainter, bare paper stays the paper it is. Never darker than black ink can stand, and with white ink never brighter: small names must read over a white wall
  if (page.a > 0.) { even = mix(even, page.rgb, page.a); if (night < .5) { float y0 = dot(even, Y); even = mix(even, vec3(1.), clamp((L0 - y0) / max(1. - y0, 1e-3), 0., 1.)); } else even *= min(1., max(.085, dot(page.rgb, Y)) / max(dot(even, Y), 1e-3)); }
  c = mix(c, even, mix(night > .5 ? .86 : .1, 1., ink));
  // light. A window to the upper left, its fainter echo where the light leaves the glass, and whatever the pointer lights up
  float key = dot(n, sun), lobe = pow(max(key, 0.), 2.6) + .62 * pow(max(-key, 0.), 4.) + .2, w1 = 1.05 * dpr, rim = smoothstep(w1, w1 * .25, abs(d - .75 * dpr)), in2 = smoothstep(E * .3, 0., abs(d - E * .6)) * pow(max(-key, 0.), 2.) * refl;
  float by = live * exp(-dot(v, v) / 5200.), tl = max(by, press * near); vec3 lamp = mix(vec3(1.), around / max(max(around.r, around.g), around.b), .42 * smoothstep(.02, .3, ch));
  c += lamp * spec * (rim * (lobe * 1.15 + tl * (night > .5 ? 1.3 : .8)) + F * lobe * .3 * step(1e-3, u4) + in2 * .2) ;
  c += (night > .5 ? vec3(.011) : vec3(.3)) * glow * tl * (1. + .6 * press);      // with white ink the body may hardly brighten, so the edge answers instead
  c -= (night > .5 ? 1.25 * smoothstep(.06, .5, la) : 1.) * spec * .13 * smoothstep(1.3 * dpr, 0., abs(d - 2.1 * dpr)) * (1. - .55 * pow(max(key, 0.), 2.));      // the hairline just inside the light, which is what shows on white
  o = vec4(enc(clamp(c, 0., 1.)), 1.) * cover * form + under * (1. - cover * form);
}`;
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export class OpticShader {
  constructor(canvas) {
    this.cv = canvas; const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })); this.ok = false; if (!gl) return;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); return x; };
    this.make = () => {
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr); this.u = {}; for (let i = 0, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(pr, i).name; this.u[k] = gl.getUniformLocation(pr, k); }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const q = gl.getAttribLocation(pr, 'q'); gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.size = ''; this.ok = true;
    };
    this.make(); this.atlas = document.createElement('canvas'); this.ag = this.atlas.getContext('2d', { alpha: false }); this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.gpu = []; this.wait = [];
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; this.onlost?.(); }); canvas.addEventListener('webglcontextrestored', () => { this.make(); this.onback?.(); });
  }
  // The parts of the drawing that lie behind glass, side by side in one small texture, each with a margin of what is around it
  // (the 3D view is drawn with fewer points while it moves: k says how many of its points go to one of ours)
  pack(list, cv, dpr, k = 1) {
    const cw = Math.round(cv.width / k), ch = Math.round(cv.height / k), M = Math.ceil(44 * dpr), W = 2048; let x = 0, y = 0, row = 0, w0 = 0; for (const q of list) {
      const a = Math.max(0, Math.floor(q.r.x * dpr) - M), b = Math.max(0, Math.floor(q.r.y * dpr) - M), w = Math.max(1, Math.min(cw, Math.ceil((q.r.x + q.r.w) * dpr) + M) - a), h = Math.max(1, Math.min(ch, Math.ceil((q.r.y + q.r.h) * dpr) + M) - b);
      if (x && x + w > W) { x = 0; y += row; row = 0; } q.s = { a, b, w, h, x, y }; x += w; row = Math.max(row, h); w0 = Math.max(w0, x);
    }
    const up = (v) => Math.ceil(v / 256) * 256; return [up(w0), up(y + row)];
  }
  // under: the paper. A picture that is not drawn yet, or was just made another size, is empty: that is bare paper, never black
  source(list, cv, dpr, wide = 0, under = [255, 255, 255]) {
    const k = wide ? cv.width / Math.round(wide * dpr) : 1, gl = this.gl, [w, h] = this.pack(list, cv, dpr, k), A = this.atlas, g = this.ag; if (A.width < w || A.height < h || A.width * A.height > 3 * w * h) { A.width = w; A.height = h; }
    g.fillStyle = `rgb(${under.slice(0, 3).map(Math.round).join()})`; g.fillRect(0, 0, A.width, A.height); for (const { s } of list) g.drawImage(cv, s.a * k, s.b * k, s.w * k, s.h * k, s.x, s.y, s.w, s.h);
    const size = `${A.width}x${A.height}`; if (size !== this.size) { this.size = size; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, A); } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, A); gl.generateMipmap(gl.TEXTURE_2D);
  }
  draw(list, w, h, dpr, ptr, sun, paper = [255, 255, 255]) {
    const gl = this.gl, u = this.u, W = Math.round(w * dpr), H = Math.round(h * dpr); if (!this.ok) return; if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    let q = null; if (this.timer && this.measure) { q = gl.createQuery(); gl.beginQuery(this.timer.TIME_ELAPSED_EXT, q); }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(u.view, W, H); gl.uniform1f(u.dpr, dpr); gl.uniform2f(u.ptr, ptr.x * dpr, ptr.y * dpr); gl.uniform2f(u.sun, sun[0], sun[1]); gl.uniform2f(u.atlas, this.atlas.width, this.atlas.height);
    for (const { r, p, s, look, radius, band = 0, live = 0, press = 0, form = 1 } of list) {
      if (!s) continue; const F = (k, v) => gl.uniform1f(u[k], v), P = (k) => p[k] / 100;
      gl.uniform4f(u.rect, r.x * dpr, r.y * dpr, r.w * dpr, r.h * dpr); gl.uniform2f(u.off, s.x - s.a, s.y - s.b); gl.uniform4f(u.lim, s.x + 1, s.y + 1, s.x + s.w - 1, s.y + s.h - 1); F('pad', 34 * dpr);
      F('rad', radius * dpr); F('band', band * dpr); F('depth', p.depth * dpr); F('bevel', p.bevel * dpr); F('index', p.index); F('mag', P('magnify')); F('shift', p.shift); F('disp', P('dispersion')); F('frost', p.frost * dpr); F('efrost', Math.min(p.edgeFrost, p.frost) * dpr); F('sat', P('saturation')); F('amb', P('ambient'));
      F('spec', P('specular')); F('refl', P('reflection')); F('absorb', P('absorb')); F('glow', P('glow')); F('shadow', P('shadow')); F('caustic', P('caustic')); F('lo', look.lo); F('hi', look.hi); F('night', look.mode === 'light' ? 1 : 0); F('live', live); F('press', press); F('form', form); F('busy', look.busy); gl.uniform4f(u.page, ...(p.page ? paper.map(lin) : [0, 0, 0]), p.page || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (q) { gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.wait.push(q); while (this.wait.length && gl.getQueryParameter(this.wait[0], gl.QUERY_RESULT_AVAILABLE)) { const z = this.wait.shift(); if (!gl.getParameter(this.timer.GPU_DISJOINT_EXT)) this.gpu.push(gl.getQueryParameter(z, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(z); } }
  }
}
