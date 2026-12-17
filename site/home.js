import { dotWord } from './dots.js';
import { planStory } from './dotplan.js';
import { glassAll, setSun } from './glass.js';
for (const el of document.querySelectorAll('[data-dots]')) dotWord(el, el.dataset.dots);

const stage = document.getElementById('stage');
const steps = [...document.querySelectorAll('#steps b')];
const story = planStory(document.getElementById('plan'), { onStep: (i, st) => { setSun(i >= 2 && i !== 4 ? { dx: 1, dy: -0.2, alt: 8 } : null); steps.forEach((b, j) => b.classList.toggle('on', j === i)); chips(i, st); } });

// chips with wires, PlayerZero-style annotations pinned to the plan
const C = {};
const mk = (id, text) => { const c = document.createElement('span'); c.className = 'chip glass'; c.textContent = text; stage.append(c); C[id] = c; return c; };
mk('win', 'window · east'); mk('bed', 'queen bed'); mk('sun', 'sun · 07:10 · 20 mar'); mk('eye', 'sun in eyes · 50 min'); mk('fix', 'turn 180°, back to the wall');
function place() {
  const r = stage.getBoundingClientRect(), cv = document.getElementById('plan').getBoundingClientRect();
  const at = (c, x, y, dx, dy) => { const [px, py] = story.toPx(x, y); c.style.left = (cv.left - r.left + px + dx) + 'px'; c.style.top = (cv.top - r.top + py + dy) + 'px'; };
  at(C.win, 63, 15, 24, -10); at(C.sun, 63, 6, 24, -10); at(C.bed, 44, 22, -40, 14);
  at(C.eye, 40, 14, -175, -30); at(C.fix, 55, 9, -60, -60);
}
function chips(i, { hit }) {
  const show = { win: i >= 0, bed: i >= 1, sun: i >= 2 && i !== 4, eye: i === 3, fix: i >= 4 };
  for (const [k, c] of Object.entries(C)) c.style.opacity = show[k] ? 1 : 0;
  // classList, not className: className would wipe the glass classes glass.js put on the chips
  C.eye.classList.add('hot'); C.sun.classList.add('sun'); C.fix.classList.toggle('ok', i === 5);
  C.fix.textContent = i === 5 ? 'clear · sun behind the sleeper' : 'turn 180°, back to the wall';
}
place(); addEventListener('resize', place);
glassAll();
