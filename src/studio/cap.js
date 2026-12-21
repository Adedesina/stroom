// cap.js: the body of a knob, as a small solid object under one fixed lamp. Its surface is a height field worked out in a fragment shader, so
// when it turns, the grip and the mark turn and the light stays where it is. That is what makes it look like a thing and not like a picture.
// One WebGL canvas draws every knob on the page, one after another, and only when one has moved.
const V = '#version 300 es\nin vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }';
const F = `#version 300 es
precision highp float; uniform float S, ang, jog, bad, dip, glow; uniform vec3 body, mark, lamp; uniform float pale; out vec4 o;
const float TAU = 6.2831853;
float cap(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
vec2 turn(vec2 p) { float c = cos(ang), s = sin(ang); return vec2(c * p.x + s * p.y, -s * p.x + c * p.y); }   // into the knob's own frame, up is the mark
float line(vec2 q) { return cap(q, vec2(0., .30), vec2(0., .555), .034); }
float H(vec2 p) {
  float r = length(p), R0 = mix(.62, .79, jog), R1 = R0 + mix(.055, .04, jog), R2 = .925; vec2 q = turn(p); float th = atan(q.x, q.y);
  float h = -.05 * (1. - r * r / (R0 * R0)) * step(r, R0) * (1. - jog * .4);                                      // a shallow dish for the finger
  h -= .085 * smoothstep(R0, R1, r); float n = mix(34., 72., jog), w = smoothstep(R1, R1 + .05, r) * smoothstep(R2 + .01, R2 - .05, r);
  h -= .30 * smoothstep(R1, R2, r) + w * mix(.024, .012, jog) * (.5 + .5 * cos(n * th)); h -= .5 * smoothstep(R2 - .02, R2 + .02, r);
  if (jog > .5) { float d = length(q - vec2(0., .50)); h -= .085 * (1. - smoothstep(.0, .205, d)) + .012 * (1. - smoothstep(.19, .22, d)); }
  else h -= .02 * (1. - smoothstep(-.012, .012, line(q)));
  return h;
}
float soft(float a, float b, float x) { return smoothstep(a, b, x); }
void main() {
  vec2 p = (gl_FragCoord.xy / S * 2. - 1.) * 1.16; float r = length(p), e = 2.4 / S;
  vec2 q = turn(p); vec3 N = normalize(vec3((H(p - vec2(e, 0.)) - H(p + vec2(e, 0.))) / (2. * e), (H(p - vec2(0., e)) - H(p + vec2(0., e))) / (2. * e), 1.));
  vec3 L = normalize(vec3(-.52, .72, .62)), Vw = vec3(0., 0., 1.), R = reflect(-Vw, N);
  float dif = max(dot(N, L), 0.), box = soft(.80, .97, dot(R, L)), strip = soft(.90, .985, dot(R, normalize(vec3(.75, -.45, .42)))), sky = .5 + .5 * N.y;
  float R0 = mix(.62, .79, jog), top = 1. - smoothstep(R0 - .01, R0 + .005, r);
  // the top is turned on a lathe: its fine rings throw the light into two opposite fans
  float a = atan(p.y, p.x), la = atan(L.y, L.x), fan = pow(abs(cos(a - la)), 5.) * top * smoothstep(.02, .3, r), ring = fract(sin(floor(r * S * .22) * 12.9898) * 43758.5453);
  float dent = jog * (1. - smoothstep(.19, .215, length(q - vec2(0., .50)))); fan *= 1. - dent * .75;
  vec3 c = body * (.34 + .26 * sky + .62 * dif); c += (fan * (.10 + .05 * ring) + box * .34 + strip * .10) * mix(vec3(1.), body + .25, pale * .5) * mix(1., .55, pale);
  c -= (1. - top) * .05 * (1. - pale) ; c *= 1. - .18 * smoothstep(.80, .93, r) * pale;
  c += (1. - pale) * (1. - top) * (.055 + .20 * pow(max(dot(N.xy, L.xy), 0.), 1.4) + .05 * pow(max(-dot(N.xy, L.xy), 0.), 2.));
  float m = (1. - jog) * (1. - smoothstep(-.010, .010, line(q))); vec3 mk = mix(mark, vec3(1., .30, .20), bad); c = mix(c, mk * (.86 + .14 * dif), m); c = mix(c, mix(c, vec3(1., .30, .20) * (.45 + .6 * dif), .8), dent * bad);
  float bead = jog * (1. - smoothstep(.070 - 2.5 / S, .070 + 2.5 / S, length(q - vec2(0., .50)))); c = mix(c, mix(lamp, vec3(1., .30, .20), bad) * (.82 + .3 * dif), bead);
  // while the knob is being turned, held or is the one in focus, its line is a white light: lit along its length, and glowing into the top round it
  float lit = jog > .5 ? length(q - vec2(0., .50)) - .070 : line(q), core = 1. - smoothstep(-.010, .010, lit), halo = exp(-max(lit, 0.) * 26.) * top;
  c = mix(c, vec3(1.), core * glow * (1. - bad)); c += vec3(1., .985, .96) * halo * glow * (1. - bad) * mix(.85, .30, pale);
  float A = 1. - smoothstep(.93 - 2. / S, .93 + 2. / S, r);
  // the shadow it throws on the glass: shorter when it is pressed
  float d = length((p - vec2(.035, -.065) * (1. - .5 * dip)) / vec2(1., 1.02)), sh = (1. - smoothstep(.80, 1.06, d)) * mix(.40, .34, pale);
  o = vec4(clamp(c, 0., 1.) * A, A + sh * (1. - A));
}`;
let gl = null, cv = null, U = null, lost = false;
function begin() {
  cv = document.createElement('canvas'); cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); cv.addEventListener('webglcontextrestored', () => { lost = false; make(); }); gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) { lost = true; return; } make();
}
function make() {
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; }, P = gl.createProgram();
  gl.attachShader(P, sh(gl.VERTEX_SHADER, V)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, F)); gl.linkProgram(P); gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'a'), 2, gl.FLOAT, false, 0, 0);
  U = Object.fromEntries(['S', 'ang', 'jog', 'bad', 'dip', 'glow', 'body', 'mark', 'pale', 'lamp'].map((k) => [k, gl.getUniformLocation(P, k)]));
}
// draws the knob with its middle at x, y; d is the width of the knob itself. angle in radians, clockwise from the top
export function drawCap(g, x, y, d, angle, { jog = false, dark = false, lamp = null, bad = 0, dip = 0, glow = 0, dpr = 2 } = {}) {
  if (!cv) begin(); const w = (d * 1.16) / 0.93;
  if (lost) { g.save(); g.fillStyle = dark ? '#e9e8e4' : '#1a1b1a'; g.beginPath(); g.arc(x, y, d / 2, 0, 7); g.fill(); g.strokeStyle = bad ? '#ff4d33' : glow > 0.5 ? '#fff' : dark ? '#111211' : '#fff'; g.lineWidth = d * 0.05; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + Math.sin(angle) * d * 0.17, y - Math.cos(angle) * d * 0.17); g.lineTo(x + Math.sin(angle) * d * 0.32, y - Math.cos(angle) * d * 0.32); g.stroke(); g.restore(); return; }
  const S = Math.min(1024, Math.round(w * dpr * 2)); if (cv.width < S || cv.height < S) cv.width = cv.height = S; gl.viewport(0, 0, S, S); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1f(U.S, S); gl.uniform1f(U.ang, -angle); gl.uniform1f(U.jog, jog ? 1 : 0); gl.uniform1f(U.bad, bad); gl.uniform1f(U.dip, dip); gl.uniform1f(U.glow, glow); gl.uniform1f(U.pale, dark ? 1 : 0); gl.uniform3fv(U.body, dark ? [0.80, 0.79, 0.77] : [0.135, 0.138, 0.14]); gl.uniform3fv(U.mark, dark ? [0.06, 0.06, 0.06] : [1, 1, 0.99]); gl.uniform3fv(U.lamp, lamp || (dark ? [0.06, 0.06, 0.06] : [1, 1, 0.99])); gl.drawArrays(gl.TRIANGLES, 0, 3);
  g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, cv.height - S, S, S, x - w / 2, y - w / 2, w, w);
}
