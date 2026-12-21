// boot.js: starts the page of ideas.
import { read } from '../ui/dom.js';
import { force } from '../glass/glass.js';
import { Ideas } from './ideas.js';
for (const k of ['solid', 'calm']) force[k] = read(`force-${k}`, false);
document.documentElement.classList.toggle('calm', force.calm);
const q = new URLSearchParams(location.search), s = new Ideas(document.getElementById('main'), q.get('dark') ? { dark: q.get('dark') === '1' } : {});
window.lab = s; await s.start(); s.ed.wear(); s.ready = true; addEventListener('lab-force', () => s.glass.refresh());
