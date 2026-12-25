// bath.js: how many people a bathroom is for is two numbers (owner, 2026-12-24).
//
//   share   how many people share it over a day
//   once    how many can use it at the same time
// Ten people can share a bathroom that only one can use at a time, if they take turns. So a rule says which number it means, neither number is
// ever worked out from the pieces drawn, and a rule whose number nobody has given answers "could not check", never "met".
// The clock joins the two (rush): sharers x minutes each, against how long the busy time lasts, for the room and for each piece.
// The person's numbers hang on the room's tag (model.js, setRoom): share, once, toiletMins, basinMins, washMins, busy. Every rule is in rules.js with its source. All of it
// is advice: the room's card answers at once, and the list of problems has it only with the code checks on.
import { RULES } from './rules.js';
import { SYMBOLS } from './symbolset.js';

export const BATH_RULES = ['bathBasins', 'bathToilets', 'bathLavs', 'bathWash'];
const ONE = { basins: 'basin', toilets: 'toilet', wash: 'shower or bath' }, MANY = { basins: 'basins', toilets: 'toilets', wash: 'showers or baths' };
export const amount = (of, n) => `${n} ${n === 1 ? ONE[of] : MANY[of]}`;
const WC_ONLY = ['Half bath', 'Toilets'];
export const isBath = (rm, wet, enclosed) => !rm.open && !rm.out && !enclosed && (['Bath', ...WC_ONLY].includes(rm.tag) || (!rm.said?.use && wet));

// what stands in it (a double vanity has two basins)
export function fixtures(pieces) {
  const n = { basins: 0, toilets: 0, wash: 0 };
  for (const p of pieces) { const t = p.def.tag; if (t === 'vanity') n.basins += SYMBOLS[p.f.sym]?.art?.[1]?.basins || 1; else if (t === 'toilet') n.toilets++; else if (t === 'shower' || t === 'tub') n.wash++; }
  return n;
}
// what a rule asks for: { need } or { why } it cannot say
function asks(R, said) {
  const n = said?.[R.by], once = R.by === 'once'; if (!(n >= 1)) return { why: once ? 'nobody has said how many use it at the same time' : 'nobody has said how many share it' };
  if (R.each) return { n, need: Math.ceil(n / R.each - 1e-9) };
  const row = R.table.find(([a, b]) => n >= a && n <= b); return row ? { n, need: row[2] } : { n, why: `this rule covers up to ${Math.max(...R.table.map((q) => q[1]))}${once ? ' at the same time' : ' people sharing'}` };
}
// each rule's answer for a bathroom: { rule, of, by, state: 'met' | 'not met' | 'could not check', has, need, n, why }
export const judge = (tag, has, said) => BATH_RULES.filter((k) => !(RULES[k].of === 'wash' && WC_ONLY.includes(tag))).map((rule) => {
  const R = RULES[rule], q = asks(R, said), h = has[R.of]; return { rule, of: R.of, by: R.by, has: h, ...q, state: q.need == null ? 'could not check' : h >= q.need ? 'met' : 'not met' };
});
export const forWhom = (q) => (q.by === 'once' ? `${q.n} at the same time` : `${q.n} ${q.n === 1 ? 'person' : 'people'} sharing it`);

// The clock. Two sums, and both have to work (owner, 2026-12-25: the minutes are split by piece, so it can say which piece runs out first):
//   all the minutes of all the people, against the busy time: how many have to fit in the room at the same time (need)
//   the minutes at one piece, against the busy time of as many as are drawn: whether that piece can take it (parts: total, need, has, short)
// It is the least it takes, if people spread out evenly. A room without a shower or bath by its kind is not asked about one.
// mins: one number for everything, which is what the card asked for before the split. It still counts until a piece's own minutes are typed.
export const PARTS = [['toilets', 'toiletMins', 'Toilet'], ['basins', 'basinMins', 'Basin'], ['wash', 'washMins', 'Shower or bath']];
const least = (minutes, busy) => Math.ceil(minutes / busy - 1e-9);
export function rush(said, tag = 'Bath', has = null) {
  const R = RULES.bathMinutes, busy = said?.busy ?? R.busy, rows = PARTS.filter(([of]) => !(of === 'wash' && WC_ONLY.includes(tag))).map(([of, key, name]) => ({ of, key, name, typed: said?.[key] != null, mins: said?.[key] ?? R[of] }));
  const lump = said?.mins != null && !rows.some((q) => q.typed), mins = lump ? said.mins : rows.reduce((n, q) => n + q.mins, 0), own = said?.busy != null && (lump || rows.every((q) => q.typed)), c = { mins, busy, own, lump, parts: rows };
  if (!(said?.share >= 1)) return c;
  c.total = said.share * mins; c.need = Math.max(1, least(c.total, busy)); if (lump || !has) return c;
  for (const q of rows) { q.total = said.share * q.mins; q.need = least(q.total, busy); q.has = has[q.of]; q.short = Math.max(0, q.need - q.has); q.load = q.total ? q.total / (busy * q.has) : 0; }
  const top = Math.max(...rows.map((q) => q.load)); c.first = top > 0 ? rows.filter((q) => q.load === top || q.load > top - 1e-9) : []; return c;
}
