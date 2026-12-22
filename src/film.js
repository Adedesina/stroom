// film.js: one steady turn round something in 3D, saved as a clip. The view does the filming (film() in view3d.js) and the browser's own
// recorder does the writing, so nothing leaves the computer and no library is needed.
// A clip is only handed over when the whole turn was recorded: one that was stopped, or that the browser held back, is thrown away.
const TYPES = [['video/mp4;codecs=avc1.640028', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm']];
export const filmType = () => (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? null : TYPES.find(([t]) => MediaRecorder.isTypeSupported(t)) || null);
export const CLIP = { size: [1920, 1080], fps: 30, turn: 90, seconds: 8, hold: 0.4 };
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
// { done: { blob, ext } | { why }, stop() }, or null when there is nothing there to film
export function record(v3d, what, opts = {}) {
  const o = { ...CLIP, ...opts }, type = filmType(); if (!type) return { done: Promise.resolve({ why: 'none' }), stop() {} };
  const shot = v3d.film(what, { ...v3d.from(), turn: o.turn, fill: 0.8, size: o.size }); if (!shot) return null;
  let why = null; const stop = (w = 'stopped') => { why ||= w; shot.end(); }, away = () => { if (document.hidden) stop('hidden'); };
  const done = (async () => {
    const stream = v3d.canvas.captureStream(o.fps), bits = [];
    try {
      const rec = new MediaRecorder(stream, { mimeType: type[0], videoBitsPerSecond: 16e6 }), ended = new Promise((r) => { rec.onstop = r; rec.onerror = () => { stop('failed'); r(); }; });
      rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); }; document.addEventListener('visibilitychange', away); away();
      rec.start(); await wait(o.hold); const whole = !why && await shot.play(o.seconds); if (whole) await wait(o.hold); if (rec.state !== 'inactive') rec.stop(); await ended;
      if (why || !whole) return { why: why || 'stopped' }; const blob = new Blob(bits, { type: type[0].split(';')[0] }); return blob.size ? { blob, ext: type[1] } : { why: 'failed' };
    } catch (e) { console.error(e); return { why: 'failed' }; }
    finally { document.removeEventListener('visibilitychange', away); for (const t of stream.getTracks()) t.stop(); shot.end(); }
  })();
  return { done, stop };
}
