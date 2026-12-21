// Floating Studio as it was before the trays, kept to compare: lab/studio/studio.js over real drawings.
import { Studio } from '../studio/studio.js'; import { h } from '../ui/dom.js';
export async function open(host) {
  document.body.classList.add('full'); const q = new URLSearchParams(location.hash.split('?')[1] || ''), s = new Studio(host, { ...(q.get('drawing') ? { drawing: q.get('drawing') } : {}), ...(q.get('dark') ? { dark: q.get('dark') === '1' } : {}) }); window.lab = s; await s.start(); s.ready = true; const re = () => s.glass.refresh(); addEventListener('lab-force', re);
  const ix = h('nav', { class: 'cnav', 'aria-label': 'Design Lab' }, h('a', { href: '#start' }, 'Lab')); host.append(ix); return () => { removeEventListener('lab-force', re); s.destroy(); ix.remove(); window.lab = null; };
}
