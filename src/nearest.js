// nearest.js: how far a point is from the nearest of many that stand in lines, as the points along windows do (2026-12-25).
// Points with the same y are one line, the rest go by their x. In a line only the two neighbours can be the nearest, so only they are measured: the answer is the one that measuring all of them gives.
export function nearestOf(pts) {
  const by = new Map(); for (const p of pts) { const l = by.get(p.y); if (l) l.push(p); else by.set(p.y, [p]); }
  const rows = [], cols = new Map(); for (const L of by.values()) { if (L.length > 1) rows.push(L); else { const p = L[0], l = cols.get(p.x); if (l) l.push(p); else cols.set(p.x, [p]); } }
  const lines = [...rows.map((L) => ({ v: Float64Array.from(L, (p) => p.x).sort(), at: L[0].y, row: true })), ...[...cols.values()].map((L) => ({ v: Float64Array.from(L, (p) => p.y).sort(), at: L[0].x, row: false }))];
  // the square of the distance
  return (x, y) => {
    let best = Infinity;
    for (const { v, at, row } of lines) {
      const a = row ? x : y, o = row ? y - at : x - at, oo = o ** 2; if (oo >= best) continue;
      let lo = 0, hi = v.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v[m] < a) lo = m + 1; else hi = m; }
      for (let i = lo - 1; i <= lo; i++) if (i >= 0 && i < v.length) { const d = (a - v[i]) ** 2 + oo; if (d < best) best = d; }
    }
    return best;
  };
}
