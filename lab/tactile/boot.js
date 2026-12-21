// boot.js: starts the page of trays.
import { read } from '../ui/dom.js';
import { force } from '../glass/glass.js';
import { Demo } from './tactile.js';
for (const k of ['solid', 'calm']) force[k] = read(`force-${k}`, false);
document.documentElement.classList.toggle('calm', force.calm);
const q = new URLSearchParams(location.search), s = new Demo(document.getElementById('main'), { ...(q.get('dark') ? { dark: q.get('dark') === '1' } : {}), ...(q.get('drawing') ? { drawing: q.get('drawing') } : {}) });
window.lab = s; await s.start(); s.ed.wear(); s.ready = true; if (s.ed.failed) s.use('check'); addEventListener('lab-force', () => s.glass.refresh());
if (q.get('open')) s.use(q.get('open'));
