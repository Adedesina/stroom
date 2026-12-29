// link.js: a drawing carried by a link, to open it on another device (2026-12-29).
// It is packed and locked here, in the browser, and only then kept on the site (api/drawing.py). The key is in the link after the #, which a browser never sends: whoever has the link can open the
// drawing, and the site that keeps it cannot. (The way Excalidraw's links work.) A link opens a copy as it was when the link was made. Nothing here touches the page.
const MAGIC = new TextEncoder().encode('STRM1'), IV = 12, GOES = 3e6, MOST = 60e6;      // GOES: bytes a link can carry, as in api/drawing.py. MOST: characters of a drawing unpacked, so that a small file cannot fill the memory
const b64 = (u) => btoa(String.fromCharCode(...u)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''), unb64 = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const through = (u, t) => new Blob([u]).stream().pipeThrough(t);
export class LinkError extends Error { constructor(why) { super(why); this.why = why; } }

export async function lock(text) {
  const raw = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(IV)), key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']), small = await new Response(through(new TextEncoder().encode(text), new CompressionStream('deflate-raw'))).arrayBuffer();
  const shut = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, small)), body = new Uint8Array(MAGIC.length + IV + shut.length); body.set(MAGIC); body.set(iv, MAGIC.length); body.set(shut, MAGIC.length + IV); return { key: b64(raw), body };
}
export async function unlock(body, k) {
  if (!MAGIC.every((c, i) => body[i] === c)) throw new LinkError('broken'); let open;
  try { open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: body.slice(MAGIC.length, MAGIC.length + IV) }, await crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['decrypt']), body.slice(MAGIC.length + IV)); } catch (e) { throw new LinkError('broken'); }
  const r = through(new Uint8Array(open), new DecompressionStream('deflate-raw')).pipeThrough(new TextDecoderStream()).getReader(); let text = ''; try { for (;;) { const { done, value } = await r.read(); if (done) return text; text += value; if (text.length > MOST) throw 0; } } catch (e) { r.cancel().catch(() => {}); throw new LinkError('broken'); }
}
// what a link says: { id, key }, or null when it carries no drawing
export const inLink = (hash) => { const m = /^#d=([\w-]{12})\.([\w-]{22})$/.exec(hash || ''); return m && { id: m[1], key: m[2] }; };
export const carries = (hash) => /^#d=/.test(hash || '');
const WHY = { 404: 'gone', 400: 'broken', 413: 'big', 503: 'off' };
const ask = async (url, o) => { let r; try { r = await fetch(url, { cache: 'no-store', ...o }); } catch (e) { throw new LinkError('offline'); } if (!r.ok) throw new LinkError(WHY[r.status] || 'offline'); return r; };
// keep this drawing on the site and give the link to it
export async function linkTo(text, at = location) { const { key, body } = await lock(text); if (body.length > GOES) throw new LinkError('big'); const { id } = await (await ask('/api/drawing', { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' } })).json(); return `${at.origin}${at.pathname}#d=${id}.${key}`; }
export async function fromLink(hash) { const l = inLink(hash); if (!l) throw new LinkError('broken'); return unlock(new Uint8Array(await (await ask(`/api/drawing?id=${l.id}`)).arrayBuffer()), l.key); }
export const TOLD = {
  gone: 'There is no drawing behind this link any more. Make a new link', broken: 'This link is not whole. Copy it again, all of it', big: 'This drawing is too big for a link. Save it to a file instead', off: 'Links are not switched on for this site yet. Save to a file instead', offline: 'The drawing could not be reached. Check the connection and try again',
};
