// bath.js: how many people a bathroom is for is two numbers (owner, 2026-12-24).
//
//   share   how many people share it over a day
//   once    how many can use it at the same time
// Ten people can share a bathroom that only one can use at a time, if they take turns. So a rule says which number it means, neither number is
// ever worked out from the pieces drawn, and a rule whose number nobody has given answers "could not check", never "met".
// The clock joins the two (rush): sharers x minutes each, against how long the busy time lasts.
// The person's numbers hang on the room's tag (model.js, setRoom): share, once, mins, busy. Every rule is in rules.js with its source. All of it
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

// the least that has to be possible at the same time, if people spread out evenly over the busy time
export function rush(said) {
  const mins = said?.mins ?? RULES.bathMinutes.value, busy = said?.busy ?? RULES.bathMinutes.busy, own = said?.mins != null && said?.busy != null; if (!(said?.share >= 1)) return { mins, busy, own };
  const total = said.share * mins; return { mins, busy, own, total, need: Math.max(1, Math.ceil(total / busy - 1e-9)) };
}
