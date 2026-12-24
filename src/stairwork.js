// stairwork.js: does a stair pass through itself, the floor above or a guard (stairclash.js)? Worked out on a processor core of its own, because it takes a second or two and nobody
// should wait for it. In: { st, rise, slab, ctx }. Out: { bad: [{ k, msg, at }] }, the worst first. It listens before it has loaded, so that no question is lost.
const all = Promise.all([import('./stairs.js'), import('./stairparts.js'), import('./stairclash.js')]);
// asked with `keys` (what the code speaks against), it answers with what puts it right instead (stairfix.js): { offers }
onmessage = async ({ data: { st, rise, slab, tops, ctx, keys, room, over } }) => {
  if (keys) { let offers = null; try { offers = (await import('./stairfix.js')).offers({ ...st, id: 'st' }, rise, slab, keys, room, over); } catch (e) { console.warn('no fix could be worked out', e); } postMessage({ offers }); return; }
  const bad = [];
  try {
    const [{ stairPlan }, { partsOfStair }, { clashesOf }] = await all, pl = stairPlan({ ...st, id: 'st' }, rise, slab), { parts } = partsOfStair(pl, tops?.length ? { guards: tops } : {}), at = (p) => p && { x: p[0], y: p[1] };
    if (parts.length) { const r = clashesOf(parts, { ...ctx, walk: pl.walk, width: pl.width }), c = r.clashes; if (c.length) bad.push({ k: 'through', msg: `${c[0].say}${c.length > 1 ? `, and ${c.length - 1} more` : ''}`, at: at(c[0].at) }); if (r.head?.blocks) bad.push({ k: 'pass', msg: `Somebody of 5 ft 8 in cannot pass: ${r.head.say}`, at: at(r.head.at) }); }
  } catch (e) { console.warn('a stair could not be checked', e); }
  postMessage({ bad });
};
