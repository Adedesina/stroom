// distribute.js: equal things along a length (2026-12-20). Pure arithmetic: no walls, no arches, no units of its own.
// Every length is in whatever unit the caller uses, as long as it is the same one.
//
//   length  the room there is          n      how many
//   width   each thing's own width     ends   how the two end gaps relate to the gap between: 'half', 'full' or 'none'
//
// gap = what is left over / how many gaps' worth of room there is. With 'half', two half gaps at the ends make one whole one.
export const ENDS = { half: 1, full: 2, none: 0 };
const shares = (n, ends) => n - 1 + ENDS[ends];
const EPS = 1e-6;

// one arrangement: { n, width, gap, end, at: [start of each] } or null when they do not fit
export function arrange({ length, width, n, ends = 'half', min = 0 }) {
  if (!(n >= 1) || !(width > 0) || !(ends in ENDS)) return null;
  const left = length - n * width, k = shares(n, ends); if (left < -EPS) return null;
  // a single thing with no end gaps has nowhere to put what is left: it goes in the middle
  const gap = k ? Math.max(0, left) / k : 0, end = k ? (gap * ENDS[ends]) / 2 : left / 2;
  if (n > 1 && gap < min - EPS) return null;
  return { n, width, gap, end, at: Array.from({ length: n }, (_, i) => end + i * (width + gap)) };
}
// the most that fit, and every arrangement from one up to that
export function most({ length, width, ends = 'half', min = 0 }) {
  if (!(width > 0)) return 0; const k = ENDS[ends] - 1;      // n * width + (n + k) * min <= length
  return Math.max(0, Math.floor((length - k * min + EPS) / (width + min)));
}
export function options(o) {
  const out = []; for (let n = 1, m = Math.min(400, most(o)); n <= m; n++) { const a = arrange({ ...o, n }); if (a) out.push(a); } return out;
}
// the number whose gap is nearest to the one asked for
export function nearest(o, gap) { return options({ ...o, min: 0 }).reduce((b, a) => (!b || Math.abs(a.gap - gap) < Math.abs(b.gap - gap) ? a : b), null); }
