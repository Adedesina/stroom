// solids-work.js: the slow joins and cuts of solids.js, on a processor core of their own (2026-12-22), and the plan of what comes out. It runs the very same code as the page does,
// so the answer is the same solid. It listens before it has loaded: a question that comes while the solids library is still loading would be lost otherwise.
const all = Promise.all([import('./solids.js'), import('./carve.js')]);
onmessage = async ({ data: { n, sh, shapes, id } }) => {
  const [{ solidOf, shapesOn, packed }, { preOf }] = await all, send = (m, w) => { const q = packed(m); postMessage({ n, m: q, w, pre: m.t.length ? preOf(m) : null }, [q.v.buffer, q.t.buffer, q.s.buffer]); };
  if (sh) { const m = solidOf(sh); if (m.say) postMessage({ n, say: m.say }); else send(m); return; }
  const r = shapesOn({ shapes }), b = r.bodies.find((x) => x.id === id); send(b ? b.mesh : { v: [], t: [], faces: {} }, r.wrong.filter((x) => x.id === id).map((x) => x.say));
};
