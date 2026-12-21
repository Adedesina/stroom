// Floating Studio: every tool opens a tray (lab/tactile/tactile.js, over lab/ideas/ and lab/studio/), on real drawings.
import { Tactile } from '../tactile/tactile.js'; import { h } from '../ui/dom.js';
export async function open(host) {
  document.body.classList.add('full'); const q = new URLSearchParams(location.hash.split('?')[1] || ''), s = new Tactile(host, { ...(q.get('drawing') ? { drawing: q.get('drawing') } : {}), ...(q.get('dark') ? { dark: q.get('dark') === '1' } : {}) }); window.lab = s; await s.start(); s.ed.wear(); s.ready = true; if (s.ed.failed) s.use('check'); const re = () => s.glass.refresh(); addEventListener('lab-force', re);
  const ix = h('nav', { class: 'cnav', 'aria-label': 'Design Lab' }, h('a', { href: '#start' }, 'Lab')); host.append(ix); return () => { removeEventListener('lab-force', re); s.destroy(); ix.remove(); window.lab = null; };
}
