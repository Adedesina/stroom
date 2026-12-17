// Spatial Git: branches of ops. State at any step = replay. Editing the past forks.
import { baseState, applyOp, rid } from './model.js';

// v2: projects on a real site. A v1 project (the made-up test shell) is left where it is in storage, untouched;
// only its site lookup is carried over, so a site you found is not lost.
const KEY = 'stroom.project.v2', OLD = 'roomgraph.project.v1';

export function newProject(shell, ops = []) {
  return { v: 1, shell, current: 'main', head: ops.length,
    branches: { main: { id: 'main', name: 'main', parent: null, forkAt: 0, ops: [...ops], created: Date.now() } } };
}

export const branch = (p) => p.branches[p.current];

export function stateAt(p, n = p.head) {
  const s = baseState(p.shell), ops = branch(p).ops;
  for (let i = 0; i < Math.min(n, ops.length); i++) applyOp(s, ops[i]);
  return s;
}

export function commit(p, op) {
  let forked = null;
  if (p.head < branch(p).ops.length) forked = fork(p, `${branch(p).name} @ step ${p.head}`);
  branch(p).ops.push(op);
  p.head = branch(p).ops.length;
  branch(p).redo = [];          // a new edit ends the redo trail
  return forked;
}

export function fork(p, name) {
  const b = branch(p), id = rid('b');
  p.branches[id] = { id, name: name || `${b.name} fork`, parent: b.id, forkAt: p.head, ops: b.ops.slice(0, p.head), created: Date.now() };
  p.current = id;
  return p.branches[id];
}

export function switchTo(p, id) { p.current = id; p.head = p.branches[id].ops.length; }

export function undo(p) {
  const b = branch(p);
  if (p.head < b.ops.length) { p.head = Math.max(0, p.head - 1); return; }
  if (b.ops.length) { (b.redo ||= []).push(b.ops.pop()); p.head = b.ops.length; }
}
// Redo puts back what undo took off the tip of this branch (saved with the project, so it survives a reload).
export function redo(p) {
  const b = branch(p);
  if (p.head < b.ops.length) { p.head++; return true; }
  if (b.redo && b.redo.length) { b.ops.push(b.redo.pop()); p.head = b.ops.length; return true; }
  return false;
}

export function removeBranch(p, id) {
  if (id === 'main') return;
  for (const b of Object.values(p.branches)) if (b.parent === id) b.parent = p.branches[id].parent;
  delete p.branches[id];
  if (p.current === id) switchTo(p, 'main');
}

// Family tree order: parents before children.
export function tree(p) {
  const out = [], walk = (id, depth) => {
    out.push({ b: p.branches[id], depth });
    for (const c of Object.values(p.branches).filter((x) => x.parent === id).sort((a, b) => a.created - b.created)) walk(c.id, depth + 1);
  };
  walk('main', 0);
  return out;
}

export function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* storage full or blocked */ } }
export function load() { try { const t = localStorage.getItem(KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
export function loadOldSite() { try { const t = localStorage.getItem(OLD); const p = t && JSON.parse(t); return p && p.compartments && p.compartments.site || null; } catch (e) { return null; } }

// Diff two analyses as plain sentences.
export function diffSentences(A, B) {
  const out = [];
  if (A.header !== B.header) out.push(`Unit changes from ${A.header} to ${B.header}.`);
  const ra = new Map(A.rooms.map((r) => [r.name, r])), rb = new Map(B.rooms.map((r) => [r.name, r]));
  for (const [n, r] of rb) {
    const o = ra.get(n);
    if (!o) out.push(`New room: ${n} (${Math.round(r.area)} sf).`);
    else if (Math.abs(o.area - r.area) >= 2) out.push(`${n}: ${Math.round(o.area)} to ${Math.round(r.area)} sf.`);
  }
  for (const [n] of ra) if (!rb.has(n)) out.push(`Lost: ${n}.`);
  const ka = new Map(A.checks.map((c) => [c.key, c])), kb = new Map(B.checks.map((c) => [c.key, c]));
  for (const [k, c] of ka) if (!kb.has(k)) out.push(`Fixed: ${c.msg}.`);
  for (const [k, c] of kb) if (!ka.has(k)) out.push(`New ${c.level === 'hard' ? 'problem' : 'warning'}: ${c.msg}.`);
  const ea = Math.round(A.metrics.efficiency * 100), eb = Math.round(B.metrics.efficiency * 100);
  if (ea !== eb) out.push(`Efficiency ${ea}% to ${eb}%.`);
  if (A.metrics.newRisers !== B.metrics.newRisers) out.push(`New plumbing risers ${A.metrics.newRisers} to ${B.metrics.newRisers}.`);
  return out.length ? out : ['No difference in rooms, checks or metrics.'];
}
