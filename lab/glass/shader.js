// shader.js: implementation C. One WebGL2 canvas between the drawing and the interface.
//
// The drawing's own canvas becomes a texture (canvas to GPU, never through a pixel read). Each panel is one quad. Its fragment shader works
// out the distance to the rounded edge, bends what is behind near that edge as a convex lens would, blurs it with the texture's mip levels,
// tints it and lights the rim. Nothing is drawn unless something changed: the drawing, a panel, or the pointer over a panel.
const VS = `#version 300 es
in vec2 q; uniform vec2 view; uniform vec4 rect; out vec2 px;
void main(){ px = rect.xy - 2. + q * (rect.zw + 4.); vec2 c = px / view * 2. - 1.; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 px; out vec4 o;
uniform sampler2D src; uniform vec2 view; uniform vec4 rect; uniform float dpr, rad, blur, refr, edge, sat, bri, hi, refl, disp, night, live, opac, fade, base; uniform vec3 tint; uniform vec2 ptr;
float sd(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r; }
// b is the spread of a Gaussian, as in CSS blur(), so one number means the same in every implementation.
// mip levels alone look blocky; a few turns of a golden spiral on the right level are smooth
vec3 see(vec2 p, float b){
  if (b < .6) return textureLod(src, p / view, 0.).rgb;
  float lod = max(0., log2(b * .9) - base); vec3 s = vec3(0.); float w = 0.;
  for (int i = 0; i < 14; i++) { float f = (float(i) + .5) / 14., a = float(i) * 2.39996, k = exp(-2. * f); s += textureLod(src, (p + vec2(cos(a), sin(a)) * sqrt(f) * b * 2.) / view, lod).rgb * k; w += k; }
  return s / w;
}
void main(){
  vec2 h = rect.zw * .5, p = px - rect.xy - h; float small = min(h.x, h.y), r = min(rad, small), d = -sd(p, h, r);
  float cover = clamp(d + .5, 0., 1.); if (cover <= 0.) discard;
  // the lens is rounder than the outline, or its corners would show a crease
  float E = min(edge, small * .92), ro = min(max(r, E * 1.25), small); vec2 e = vec2(.75, 0.);
  vec2 n = vec2(sd(p + e.xy, h, ro) - sd(p - e.xy, h, ro), sd(p + e.yx, h, ro) - sd(p - e.yx, h, ro)); n /= max(length(n), 1e-4);
  float t = E > 0. ? clamp(1. - max(d, 0.) / E, 0., 1.) : 0.;            // 1 at the rim, 0 where the glass is flat
  float bend = 1. - sqrt(max(0., 1. - t * t));                          // a quarter circle: how far a ray is pushed
  vec2 at = px - n * bend * refr; float b = blur * mix(1., .45, t);      // thinner glass at the rim scatters less
  vec3 c = see(at, b);
  if (disp > 0. && t > 0.) { float k = disp * bend * refr * .35; c.r = see(at - n * k, b).r; c.b = see(at + n * k, b).b; }
  float l = dot(c, vec3(.2126, .7152, .0722)); c = clamp(mix(vec3(l), c, sat) * bri, 0., 1.);
  // what lies just outside is mirrored in the steep part of the rim
  float f = t * t * t; if (refl > 0. && f > .01) c = mix(c, see(px + n * (E * 1.1 - d * .6), max(blur * .6, 2.)), refl * f * .55);
  c = mix(c, tint, opac * mix(1., .72, f));
  // light from the upper left, its echo at the lower right, and the pointer
  float a = dot(n, normalize(vec2(-.55, -.83))), line = smoothstep(1.3 * dpr, .2 * dpr, abs(d - .8 * dpr)), soft = f * .35;
  float lit = pow(max(a, 0.), 1.6) + .5 * pow(max(-a, 0.), 2.4) + .16;
  vec2 v = (px - ptr) / dpr; float near = live * exp(-dot(v, v) / 9000.);
  c += hi * (line * (lit * .9 + near * .7) + soft * lit * .16 + near * .07) * mix(1., .62, night);
  c -= (1. - night) * hi * .13 * smoothstep(4. * dpr, 0., abs(d - 3.2 * dpr)) * pow(max(-a, 0.), 1.2);   // the shaded side, so glass shows on white paper
  c -= (1. - night) * .10 * smoothstep(1.1 * dpr, 0., d);
  o = vec4(clamp(c, 0., 1.), 1.) * cover * fade;
}`;
export class ShaderGlass {
  constructor(canvas) {
    this.cv = canvas; const gl = (this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' })); if (!gl) { this.ok = false; return; }
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const make = () => {
      const pr = (this.pr = gl.createProgram()); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr); this.u = {}; for (let i = 0, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(pr, i).name; this.u[k] = gl.getUniformLocation(pr, k); }
      const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const q = gl.getAttribLocation(pr, 'q'); gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
      this.tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tx); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.size = ''; this.ok = true;
    };
    make(); this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.gpu = []; this.wait = [];
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; }); canvas.addEventListener('webglcontextrestored', () => { make(); this.onback?.(); });
  }
  // the drawing changed: hand it to the GPU. half: every panel blurs enough to hide it, so a half size copy will do, at a quarter of the cost
  source(cv, half = false) {
    const gl = this.gl; if (!this.ok || !cv.width) return; let from = cv; if (half) { const c = (this.half ||= document.createElement('canvas')), w = Math.ceil(cv.width / 2), h = Math.ceil(cv.height / 2); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = (this.hg ||= c.getContext('2d', { alpha: false })); g.imageSmoothingQuality = 'medium'; g.drawImage(cv, 0, 0, w, h); from = c; }
    const size = `${from.width}x${from.height}`; this.base = half ? 1 : 0;
    if (size !== this.size) { this.size = size; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from); } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, from);
    this.stale = true;
  }
  draw(panels, w, h, dpr, ptr) {
    const gl = this.gl, u = this.u; if (!this.ok) return; const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    let q = null; if (this.timer && this.measure) { q = gl.createQuery(); gl.beginQuery(this.timer.TIME_ELAPSED_EXT, q); }
    if (this.stale) { gl.generateMipmap(gl.TEXTURE_2D); this.stale = false; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(u.view, W, H); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.base, this.base || 0); gl.uniform2f(u.ptr, ptr.x * dpr, ptr.y * dpr);
    for (const { r, p, look, radius, live, fade = 1 } of panels) {
      gl.uniform4f(u.rect, r.x * dpr, r.y * dpr, r.w * dpr, r.h * dpr); gl.uniform1f(u.rad, radius * dpr); gl.uniform1f(u.blur, p.blur * dpr); gl.uniform1f(u.refr, p.refraction * dpr); gl.uniform1f(u.edge, p.edge * dpr);
      gl.uniform1f(u.sat, p.saturation / 100); gl.uniform1f(u.bri, p.brightness / 100); gl.uniform1f(u.hi, p.highlight / 100); gl.uniform1f(u.refl, p.reflection / 100); gl.uniform1f(u.disp, p.dispersion / 100);
      gl.uniform1f(u.night, look.mode === 'light' ? 1 : 0); gl.uniform1f(u.live, live ? 1 : 0); gl.uniform1f(u.opac, look.opacity); gl.uniform1f(u.fade, fade); gl.uniform3f(u.tint, ...look.tint.map((v) => v / 255)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (q) { gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.wait.push(q); this.collect(); }
  }
  // GPU times come back some frames later; a disjoint reading is thrown away
  collect() { const gl = this.gl; while (this.wait.length && gl.getQueryParameter(this.wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.wait.shift(); if (!gl.getParameter(this.timer.GPU_DISJOINT_EXT)) this.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); } }
}
