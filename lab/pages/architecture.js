import { Floating } from '../concepts/a.js';
export async function open(host) { const s = new Floating(host); window.lab = s; await s.start(); s.run('elevation'); const re = () => s.glass.refresh(); addEventListener('lab-force', re); return () => { removeEventListener('lab-force', re); s.destroy(); }; }
