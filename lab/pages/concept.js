import { Floating } from '../concepts/a.js'; import { Centre } from '../concepts/b.js'; import { Canvas } from '../concepts/c.js'; import { h } from '../ui/dom.js';
const ALL = { a: Floating, b: Centre, c: Canvas };
export async function open(host, k) {
  document.body.classList.add('full'); const s = new (ALL[k] || Floating)(host); window.lab = s; await s.start(); const re = () => s.glass.refresh(); addEventListener('lab-force', re);
  const ix = h('nav', { class: 'cnav', 'aria-label': 'Concepts' }, h('a', { href: '#start' }, 'Lab'), ...Object.keys(ALL).map((c) => h('a', { href: `#concept-${c}`, 'aria-current': c === k ? 'page' : null }, c.toUpperCase()))); host.append(ix); return () => { removeEventListener('lab-force', re); s.destroy(); ix.remove(); window.lab = null; };
}
