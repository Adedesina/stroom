// pdf.js: a PDF at a true size, with no library. A page holds pictures and what is drawn on it with a pen that has the few methods of a 2D canvas Stroom's drawings use: so one piece of code draws on the screen and on the page, and on the
// page its lines and words stay sharp and can be picked. Units are those of a browser: 96 to the inch, y down.
const K = 72 / 96, n2 = (v) => +v.toFixed(3) + '', CP = { '′': 39, '″': 34, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '−': 0x96, '–': 0x96, '—': 0x97, '•': 0x95, '…': 0x85, '€': 0x80, '™': 0x99 };
// a line of text in the letters every PDF reader has, or null: another alphabet is not in them
export const coded = (t) => { const out = []; for (const c of `${t}`) { const v = CP[c] ?? (c.codePointAt(0) < 0x7f || (c.codePointAt(0) >= 0xa0 && c.codePointAt(0) <= 0xff) ? c.codePointAt(0) : -1); if (v < 32) return null; out.push(v); } return out; };
const hex = (c) => { const g = hex.g ||= document.createElement('canvas').getContext('2d'); g.fillStyle = '#000'; g.fillStyle = c; const v = parseInt(`${g.fillStyle}`.slice(1, 7), 16) || 0; return [16, 8, 0].map((k) => n2(((v >> k) & 255) / 255)).join(' '); };
export class Pen {
  constructor(w, h) { this.H = h; this.ops = []; this.missed = false; this.S = []; Object.assign(this, { m: [1, 0, 0, 1, 0, 0], font: '400 10px Helvetica', textAlign: 'left', textBaseline: 'alphabetic', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineJoin: 'miter', dash: [], path: [] }); this.ruler = document.createElement('canvas').getContext('2d'); void w; }
  save() { const { m, font, textAlign, textBaseline, fillStyle, strokeStyle, lineWidth, lineJoin, dash } = this; this.S.push({ m: [...m], font, textAlign, textBaseline, fillStyle, strokeStyle, lineWidth, lineJoin, dash }); } restore() { Object.assign(this, this.S.pop()); }
  translate(x, y) { const m = this.m; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; } rotate(a) { const [p, q, r, s, e, f] = this.m, c = Math.cos(a), d = Math.sin(a); this.m = [p * c + r * d, q * c + s * d, r * c - p * d, s * c - q * d, e, f]; }
  setLineDash(L) { this.dash = [...L]; }
  at(x, y) { const m = this.m; return [(m[0] * x + m[2] * y + m[4]) * K, (this.H - (m[1] * x + m[3] * y + m[5])) * K]; }
  beginPath() { this.path = []; } moveTo(x, y) { this.path.push(`${this.at(x, y).map(n2).join(' ')} m`); this.last = [x, y]; } lineTo(x, y) { this.path.push(`${this.at(x, y).map(n2).join(' ')} ${this.path.length ? 'l' : 'm'}`); this.last = [x, y]; } closePath() { this.path.push('h'); }
  arc(cx, cy, r, a, b) { const n = Math.max(1, Math.ceil(Math.min(b - a, Math.PI * 2) / (Math.PI / 2) - 1e-9)), d = Math.min(b - a, Math.PI * 2) / n, t = (4 / 3) * Math.tan(d / 4) * r; for (let i = 0; i < n; i++) { const p = a + i * d, q = p + d, A = [cx + r * Math.cos(p), cy + r * Math.sin(p)], B = [cx + r * Math.cos(q), cy + r * Math.sin(q)]; if (!i) this.lineTo(...A); this.path.push(`${[[A[0] - t * Math.sin(p), A[1] + t * Math.cos(p)], [B[0] + t * Math.sin(q), B[1] - t * Math.cos(q)], B].flatMap((v) => this.at(...v)).map(n2).join(' ')} c`); } }
  stroke() { this.ops.push(`q ${hex(this.strokeStyle)} RG ${n2(this.lineWidth * K)} w [${this.dash.map((v) => n2(v * K)).join(' ')}] 0 d ${this.path.join(' ')} S Q`); } fill() { this.ops.push(`${hex(this.fillStyle)} rg ${this.path.join(' ')} f`); }
  fillRect(x, y, w, h) { this.beginPath(); this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.fill(); }
  get face() { const q = this.font.match(/(?:(\d+|bold)\s+)?([\d.]+)px/) || [], w = q[1] === 'bold' ? 700 : +q[1] || 400; return { size: +q[2] || 10, bold: w >= 600 }; }
  measureText(t) { const f = this.face; this.ruler.font = `${f.bold ? 'bold' : 'normal'} ${f.size}px Helvetica, Arial, sans-serif`; return this.ruler.measureText(t); }
  say(t, x, y, how) {
    const c = coded(t); if (!c) { this.missed = true; return; } const f = this.face, w = this.textAlign === 'left' ? 0 : this.measureText(t).width * (this.textAlign === 'center' ? 0.5 : 1), [px, py] = this.at(x - w, y + (this.textBaseline === 'middle' ? f.size * 0.35 : 0)), m = this.m;
    this.ops.push(`q BT /${f.bold ? 'B' : 'R'} ${n2(f.size * K)} Tf ${how} ${[m[0], -m[1], -m[2], m[3]].map(n2).join(' ')} ${n2(px)} ${n2(py)} Tm <${c.map((v) => v.toString(16).padStart(2, '0')).join('')}> Tj ET Q`);
  }
  fillText(t, x, y) { this.say(t, x, y, `${hex(this.fillStyle)} rg 0 Tr`); } strokeText(t, x, y) { this.say(t, x, y, `${hex(this.strokeStyle)} RG ${n2(this.lineWidth * K)} w 1 j 1 Tr`); }
}
const shrink = async (parts) => { const s = new Blob(parts).stream(); return new Uint8Array(await new Response(s.pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); };      // zlib, as FlateDecode wants it
// pages: [{ w, h: inches, pics: [{ canvas, x, y, w, h: in 96ths of an inch }], pen }]
export async function pdfOf(pages, title = '') {
  const E = new TextEncoder(), objs = [], add = (head, body = null) => { objs.push([head, body]); return objs.length; }, set = (i, head) => { objs[i - 1][0] = head; }, cat = add(''), tree = add(''), R = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), B = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'), kids = [];
  for (const p of pages) {
    const names = [], ops = []; for (const [i, q] of (p.pics || []).entries()) {
      const c = q.canvas, g = c.getContext('2d'), rows = []; for (let y = 0; y < c.height; y += 256) { const h = Math.min(256, c.height - y), d = g.getImageData(0, y, c.width, h).data, o = new Uint8Array(c.width * h * 3); for (let a = 0, b = 0; a < d.length; a += 4) { o[b++] = d[a]; o[b++] = d[a + 1]; o[b++] = d[a + 2]; } rows.push(o); }
      const z = await shrink(rows), id = add(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${z.length} >>`, z); names.push(`/P${i} ${id} 0 R`); ops.push(`q ${n2(q.w * K)} 0 0 ${n2(q.h * K)} ${n2(q.x * K)} ${n2((p.h * 96 - q.y - q.h) * K)} cm /P${i} Do Q`);
    }
    const z = await shrink([E.encode([...ops, ...(p.pen?.ops || [])].join('\n'))]), body = add(`<< /Filter /FlateDecode /Length ${z.length} >>`, z); kids.push(add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${n2(p.w * 72)} ${n2(p.h * 72)}] /Resources << /Font << /R ${R} 0 R /B ${B} 0 R >> /XObject << ${names.join(' ')} >> >> /Contents ${body} 0 R >>`));
  }
  // PrintScaling None: a reader offers to print it at its own size, not fitted to the paper
  set(cat, `<< /Type /Catalog /Pages ${tree} 0 R /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >> >>`); set(tree, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`); const u16 = [...title].flatMap((c) => (c.codePointAt(0) < 0x10000 ? [c.charCodeAt(0)] : [63])).map((v) => v.toString(16).padStart(4, '0')).join(''), info = add(`<< /Title <feff${u16}> /Producer (Stroom) >>`);
  const out = [], at = []; let n = 0; const put = (b) => { const v = typeof b === 'string' ? E.encode(b) : b; out.push(v); n += v.length; }; put('%PDF-1.6\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10])); objs.forEach(([head, body], i) => { at.push(n); put(`${i + 1} 0 obj\n${head}\n`); if (body) { put('stream\n'); put(body); put('\nendstream\n'); } put('endobj\n'); });
  const x = n; put(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((v) => `${`${v}`.padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${x}\n%%EOF\n`); return new Blob(out, { type: 'application/pdf' });
}
