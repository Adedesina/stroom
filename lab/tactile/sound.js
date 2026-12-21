// sound.js: the click of a notch. Off until asked for. It is made, not recorded: three thousandths of a second of noise through a narrow filter.
import { read, write } from '../ui/dom.js';
let on = read('click', false), A = null, buf = null, last = 0;
export const sounding = () => on;
export function setSound(v) { on = v; write('click', v); if (v) tick(); }
export function tick(soft = 1) {
  navigator.vibrate?.(4); if (!on) return; const t = performance.now(); if (t - last < 14) return; last = t;
  try { A ||= new AudioContext(); if (A.state === 'suspended') A.resume(); if (!buf) { buf = A.createBuffer(1, A.sampleRate * 0.012, A.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (A.sampleRate * 0.0016)); }
    const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.4; g.gain.value = 0.22 * soft; s.connect(f).connect(g).connect(A.destination); s.start(); } catch (e) { /* no sound here: the notch is still seen */ }
}
