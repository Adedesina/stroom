// finger.js: Stroom by finger, on a tablet or a phone (docs/geometry/STAIRS.md, section 11). What a mouse does with a double-click, a right-click, Shift or a key has one way here:
//   a tap                 a click. What is put down with one tap goes down where the finger is lifted, so it can slide to its place first, and a second finger zooms instead
//   two taps              a double-click, also in browsers that do not say so
//   Done, or Cancel       Enter, Esc and the right-click: a button over the tray while something is being drawn or placed. Undo takes the last point back meanwhile
//   a finger held still   on the plan: Shift-click, one more thing picked or one less. On a button: its name, and the button is not pressed
import { h } from './studio/dom.js';
export const finger = { on: matchMedia('(pointer: coarse)').matches };
const SLOP = 10, HOLD = 480;
// how much farther a finger reaches than the pointer of a mouse, and how far either moves before it drags
export const reach = () => (finger.on ? 1.9 : 1), slop = (e) => (e.pointerType === 'touch' ? SLOP : 4);
addEventListener('pointerdown', (e) => { finger.on = e.pointerType === 'touch'; }, true);

// two taps on one spot. Where the browser says so itself, that one counts; it is never said twice
{
  let last = null, down = null, pair = 0, said = 0;
  addEventListener('pointerdown', (e) => { down = e.pointerType === 'touch' && e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; }, true);
  addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch') return; const d = down; down = null; if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLOP || e.timeStamp - d.t > 350) { last = null; return; }
    if (!last || d.t - last.t > 380 || Math.hypot(e.clientX - last.x, e.clientY - last.y) > 26) { last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; return; }
    last = null; const to = e.target, at = { bubbles: true, cancelable: true, view: window, detail: 2, clientX: e.clientX, clientY: e.clientY }; pair++; setTimeout(() => { if (to.isConnected && said !== pair) to.dispatchEvent(new MouseEvent('dblclick', at)); }, 30);
  }, true);
  addEventListener('pointercancel', () => { last = down = null; }, true);
  addEventListener('dblclick', (e) => { if (!finger.on || !pair) return; if (said === pair) { e.stopImmediatePropagation(); e.preventDefault(); } said = pair; }, true);
}

// a card that opens under the finger does not take the tap that opened it. What was pressed was the drawing, so the click that follows is not for the card
{
  let on = null, t0 = 0; const stray = (e) => { if (e.isTrusted && e.detail && on && performance.now() - t0 < 1000 && e.target.closest?.('.panel, .fing')) { e.preventDefault(); e.stopImmediatePropagation(); } };
  addEventListener('pointerdown', (e) => { on = e.pointerType === 'touch' && !e.target.closest?.('.panel, .fing, input, button') ? e.target : null; }, true); addEventListener('pointerup', () => { t0 = performance.now(); }, true);
  for (const k of ['mousedown', 'mouseup', 'click']) addEventListener(k, stray, true);
}

// two fingers zoom the drawing, never the page: the tools would leave the screen (touch-action in studio.css; Safari has an event of its own for it)
for (const k of ['gesturestart', 'gesturechange']) document.addEventListener(k, (e) => e.preventDefault(), { passive: false });
// a pinch on a trackpad comes as a wheel with Control. Over the drawing it zooms the drawing; over a card or a bar the browser would blow up the whole page and push the tools off the screen. A page that is blown up already may go back
window.addEventListener('wheel', (e) => { if (e.ctrlKey && (globalThis.visualViewport?.scale ?? 1) < 1.01) e.preventDefault(); }, { capture: true, passive: false });

// a number in a panel that is pressed is typed over, not added to: 4 in a field that says 1 is 4, not 14
{
  let fresh = null; addEventListener('focusin', (e) => { fresh = e.target.matches?.('.sheet-b input:is([type=number], [type=text], :not([type]))') ? e.target : null; }, true);
  addEventListener('click', (e) => { const i = fresh; fresh = null; if (i && i === e.target && /^[\d\s'"′″¼½¾.,-]+$/.test(i.value) && (i.type === 'number' || i.selectionStart === i.selectionEnd)) i.select(); }, true);
}

// a finger that stays where it is; whoever asked calls the answer off when it moves
export function held(f) { const t = setTimeout(f, HOLD); return () => clearTimeout(t); }

// what is said on the screen, in the words of a finger
const WORDS = [
  [/Double-click or press Enter at the top\. Backspace takes a point back/, 'Done ends it at the top. Undo takes a point back'], [/Enter finishes the stair, Backspace takes back a run/, 'Done finishes the stair, Undo takes back a run'], [/, or press Enter: the last run takes the rest/, ', or tap Done: the last run takes the rest'],
  [/\. Type a number for an exact length, Shift holds the direction/, '. Slide to the spot and let go. Done ends it'], [/run through\. Enter ends it|from there\. Esc ends it/, (t) => t.replace(/(Enter|Esc) ends/, 'Done ends')], [/ Esc (lets go of it|puts it away|stops|leaves it)/, ''], [/Type how far, then Enter/, 'Type how far, then Done'], [/⌘Z undoes it/, 'Undo takes it back'],
  [/Press L to unlock (it|the wall)\.?/, 'Unlock it first'], [/ · R turns · Esc cancels/, ''], [/ · R turns(, M mirrors)?/, ''], [/ · Tab: \d+ here/, ''], [/ \(Tab: \d+ of \d+\)/i, ''], [/ · (Shift both sides|Alt free)/, ''], [/Enter or a click on the number keeps it\. Esc goes back/, 'A tap on the number keeps it'], [/Press \\ for the tools/, 'The round button brings the tools back'], [/Drag to move, or use the buttons/, 'Drag to move. Hold a finger on one more to add it'],
  [/ Enter closes it too\. Esc takes a point back/, ' Undo takes a point back'], [/ Type a number for an exact length\.?/, ''], [/, or type (a number|how far, like 4″,) and press Enter/, ''], [/\. Or type how far and press Enter/, ''], [/, or type how high and press Enter/, ''], [/, or type (a radius|both sides, like 12 x 8), then Enter/, ''], [/, or press Esc/, ''], [/Or press Enter to lift/, 'Or lift'], [/Press Enter to lift/, 'Lift'], [/then press Enter/, 'then the button'], [/\. Enter ends it/, '. The button ends it'],
  [/Point at a wall and click to put it there/, 'Tap a wall to put it there'], [/Click one, or drag it onto the plan/, 'Tap one, then the plan'],
  [/\bDouble-click\b/g, 'Tap twice'], [/\bdouble-click\b/g, 'tap twice'], [/\bClick(?=\b)/g, 'Tap'], [/\bclick(?=\b)/g, 'tap'], [/\bclicks\b/g, 'taps'], [/\bclicked\b/g, 'tapped'], [/\bPoint at\b/g, 'Slide to'],
];
export const say = (t) => (finger.on && t ? WORDS.reduce((s, [a, b]) => s.replace(a, b), `${t}`) : t);

// the button over the tray. `now` says what is under way: { t: 'Done', go }, with `field` when a number has to be typed
export function bar(stage, now, place) {
  const go = h('button', { class: 'go', type: 'button' }), i = h('input', { class: 'fi', inputmode: 'text', enterkeyhint: 'done', autocomplete: 'off', spellcheck: 'false' }), el = h('div', { class: 'fing', hidden: true, role: 'group', 'aria-label': 'What you are drawing' }, i, go); stage.append(el); let is = null;
  const run = () => { const n = is; if (!n) return; n.go(i.value); };
  go.addEventListener('click', run); i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); run(); } if (e.key === 'Escape') is?.off?.(); });
  return { el, sync() {
    const n = finger.on ? now() : null, was = is; is = n; if (!n) { if (!el.hidden) { el.hidden = true; i.blur(); } return; } if (go.textContent !== n.t) go.textContent = n.t;
    if (!n.field !== !was?.field || !was) { i.hidden = !n.field; i.value = ''; if (n.field) { i.placeholder = n.field; i.setAttribute('aria-label', n.field); } } const fresh = el.hidden; el.hidden = false; place(el); if (n.field && !n.quiet && (fresh || !was?.field)) i.focus({ preventScroll: true });
  } };
}
