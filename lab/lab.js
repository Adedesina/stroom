// lab.js: the laboratory's index. One page at a time; a page is a module in lab/pages/ with open(host) that may return a way to close it.
import { h, read, write } from './ui/dom.js';
import { force } from './glass/glass.js';
import { MARK } from './concepts/shell.js';
const PAGES = [
  ['studio', 'Floating Studio'], ['glass', 'Glass Lab'], ['studio-before', 'Studio before the trays'], ['materials', 'Materials (first lab)'], ['typography', 'Typography'], ['iconography', 'Iconography'], ['motion', 'Motion'], ['components', 'Components'], ['furniture', 'Furniture'], ['architecture', 'Architectural tools'], ['experiments', 'Interaction experiments'], ['performance', 'Performance'], ['approved', 'Approved components'],
];
const CONCEPTS = [['a', 'A  Floating Studio'], ['b', 'B  Control Centre'], ['c', 'C  Canvas First']];
const nav = document.getElementById('nav'), main = document.getElementById('main'); let close = null, turn = 0;
const go = ([k, t]) => h('a', { class: 'go', href: `#${k}`, 'data-k': k }, t);
const sw = (k, t) => h('label', {}, h('input', { type: 'checkbox', checked: !!force[k], onchange: (e) => { force[k] = e.target.checked; write(`force-${k}`, force[k]); apply(); } }), t);
const apply = () => { document.documentElement.classList.toggle('calm', force.calm); dispatchEvent(new CustomEvent('lab-force')); };
for (const k of ['solid', 'calm']) force[k] = read(`force-${k}`, false);
nav.append(h('a', { class: 'mark', href: '#start', html: `${MARK}<span>Design Lab</span>` }), ...PAGES.slice(0, 2).map(go), h('p', { class: 'nh' }, 'The first three, kept'), ...CONCEPTS.map(([k, t]) => go([`concept-${k}`, t])), h('p', { class: 'nh' }, 'Parts'), ...PAGES.slice(2).map(go), h('div', { class: 'tries' }, sw('solid', 'No transparency'), sw('calm', 'No motion')));
async function show() {
  const k = location.hash.slice(1).split('?')[0] || 'start', me = ++turn; close?.(); close = null; main.replaceChildren(); main.scrollTop = 0; document.body.classList.remove('full'); for (const a of nav.querySelectorAll('.go')) a.dataset.k === k ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  const m = k.startsWith('concept-') ? await import('./pages/concept.js') : await import(`./pages/${[...PAGES.map((p) => p[0]), 'start'].includes(k) ? k : 'start'}.js`); if (me !== turn) return; const r = await m.open(main, k.replace('concept-', '')); if (me !== turn) r?.(); else close = r;
  document.title = `${[...PAGES, ...CONCEPTS.map(([a, t]) => [`concept-${a}`, t])].find((p) => p[0] === k)?.[1] || 'Stroom'} | Design Lab`;
}
addEventListener('hashchange', show); apply(); show();
