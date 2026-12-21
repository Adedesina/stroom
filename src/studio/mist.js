// mist.js: the Studio's looks (2026-12-21). "Clear" is the drawing on paper under clear glass. "Mist" puts the drawing on a soft blue-grey field,
// after the owner's reference, with frosted panels over it. The drawing itself is not redrawn: the plan and the 3D view are painted on white as
// always, and the browser lays them on the field (screen for white ink, multiply for black), so every line, room and colour is the one the
// engine drew, and it costs nothing while you work.
//   white    white plan, white ink on the panels          (option A)
//   panels   white plan, black ink on the panels          (option B)
//   ink      black plan, black ink on the panels          (option C)
export const LOOKS = [
  ['clear', 'Clear', 'Paper under clear glass'],
  ['white', 'Mist, white', 'White drawing, white on the panels'],
  ['panels', 'Mist, black panels', 'White drawing, black on the panels'],
  ['ink', 'Mist, black drawing', 'Black drawing, black on the panels'],
];
// what each look needs from the rest of the Studio: white ink on the glass, and the plan turned to white
export const lookOf = (k) => ({ mist: k !== 'clear', whiteInk: k === 'white', whitePlan: k === 'white' || k === 'panels' });
export function wear(k) { const b = document.body; for (const [n] of LOOKS) b.classList.toggle(`look-${n}`, n === k); b.classList.toggle('mist', k !== 'clear'); b.classList.toggle('mist-white', lookOf(k).whitePlan); }
