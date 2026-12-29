// Spatial Git: branches of ops. State at any step = replay. Editing the past forks.
import { shift, shapeOf } from './gridwalls.js';
import { settleFrame } from './structure.js';
import { settled, settleLifts } from './liftwall.js';
import { baseState, applyOp, rid } from './model.js';
import { settleGrids } from './colgrid.js';
import { shapeSentences } from './shapes.js';
import { partSentences, isSame } from './compare.js';

// v2: projects on a real site. A v1 project (the made-up test shell) is left where it is in storage, untouched;
// only its site lookup is carried over, so a site you found is not lost.
const KEY = 'stroom.project.v2', OLD = 'roomgraph.project.v1';

export function newProject(shell, ops = []) {
  return { v: 1, shell, current: 'main', head: ops.length,
    branches: { main: { id: 'main', name: 'main', parent: null, forkAt: 0, ops: [...ops], created: Date.now() } } };
}

export const branch = (p) => p.branches[p.current];

// up: the grids that come up from the level below (colgrid.js), there before this level's own first step
// A step says which shape those grids had when it was made (grids; under, in drawings of 25 and 26 December 2026), if walls follow them: each step is done on the grid as it was, and at the end all goes on to the grid as it is
export function stateAt(p, n = p.head, up = null) {
  const take = (q) => { shift(s, q); settleGrids(s); settleFrame(s); if (settled(s)) settleLifts(s); }, s = baseState(p.shell), ops = branch(p).ops; if (up && Object.keys(up).length) { s.grids = structuredClone(up); settleGrids(s); }
  for (let i = 0; i < Math.min(n, ops.length); i++) { const g = ops[i].grids || (typeof ops[i].under === 'object' && ops[i].under); if (up && g) take(g); applyOp(s, ops[i]); }
  if (up) take(Object.fromEntries(Object.entries(up).map(([id, g]) => [id, shapeOf(g)])));
  return s;
}

export function commit(p, op) {
  dayMark(p); if (op.time) op = { ...op }; op.time = Date.now();      // when a step was made. Steps from before 29 December 2026 do not say
  let forked = null; if (!p.since) p.since = { b: p.current, n: p.head, lost: [] };      // the first change since the drawing was opened: what is shown as changed is counted from here
  for (const q of [p.since, p.day]) { const b = branch(p); if (q.b === b.id && b.ops.length < q.n) { q.lost = [...(b.redo || [])].reverse().slice(0, q.n - b.ops.length).concat(q.lost); q.n = b.ops.length; } }      // undone past that moment, and now another way: its steps are kept, or there would be no before
  if (p.head < branch(p).ops.length) forked = fork(p, `${branch(p).name} @ step ${p.head}`);
  branch(p).ops.push(op);
  p.head = branch(p).ops.length;
  branch(p).redo = [];          // a new edit ends the redo trail
  return forked;
}

// the drawing as it was at that moment, to be read with stateAt: null when nothing was changed since
export function before(p, q = p.since) {
  const b = q && p.branches[q.b]; if (!b) return null; const L = [...b.ops, ...[...(b.redo || [])].reverse()].slice(0, q.n).concat(q.lost); return { ...p, current: 'was', head: L.length, branches: { was: { id: 'was', ops: L } } };
}
export const countFrom = (p, now = true) => { if (now) p.since = { b: p.current, n: p.head, lost: [] }; else delete p.since; };

// ---- since yesterday ----
// At the first change of a day a mark is set: the drawing as it stood when that day began. sure: whether that is known. A step with no time may have been made this very morning,
// unless the drawing it is in was last saved before today. What is not known is never guessed: yesterday() is null then
const midnight = () => new Date().setHours(0, 0, 0, 0); let opened = 0;      // opened: when the drawing that was loaded had last been saved
// how many steps there were when the day began; -1: not known, for the last one before today's does not say when it was made
const stood = (ops, t) => { let n = ops.length; while (n && ops[n - 1].time >= t) n--; return !n || ops[n - 1].time < t || (opened > 0 && opened < t) ? n : -1; };
export const fromFile = () => { opened = 0; };      // a drawing that came in from a file: when it was last saved is not known
function dayMark(p) { const t = midnight(), { id, ops } = branch(p); if (p.day?.at !== t) { const n = stood(ops, t); p.day = { at: t, b: id, n: n < 0 ? ops.length : n, lost: [], sure: n >= 0 }; } }
export function yesterday(p) {
  const t = midnight(), { id, ops } = branch(p); if (p.branches.main?.created >= t) return { ...p, current: 'was', head: 0, branches: { was: { id: 'was', ops: [] } } };      // begun today
  if (p.day?.at === t) return p.day.sure ? before(p, p.day) : null; const n = stood(ops, t); return n < 0 ? null : before(p, { b: id, n, lost: [] });
}
export const whenOf = (op) => (op?.time ? new Date(op.time).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

export function fork(p, name) {
  dayMark(p); const b = branch(p), id = rid('b');
  p.branches[id] = { id, name: name || `${b.name} fork`, parent: b.id, forkAt: p.head, ops: b.ops.slice(0, p.head), created: Date.now() };
  p.current = id;
  return p.branches[id];
}

export function switchTo(p, id) { dayMark(p); p.current = id; p.head = p.branches[id].ops.length; }

export function undo(p) {
  dayMark(p);
  const b = branch(p);
  if (p.head < b.ops.length) { p.head = Math.max(0, p.head - 1); return; }
  if (b.ops.length) { (b.redo ||= []).push(b.ops.pop()); p.head = b.ops.length; }
}
// Redo puts back what undo took off the tip of this branch (saved with the project, so it survives a reload).
export function redo(p) {
  dayMark(p);
  const b = branch(p);
  if (p.head < b.ops.length) { p.head++; return true; }
  if (b.redo && b.redo.length) { b.ops.push(b.redo.pop()); p.head = b.ops.length; return true; }
  return false;
}

export function removeBranch(p, id) {
  if (id === 'main') return; if (p.current === id) switchTo(p, 'main'); else dayMark(p);
  for (const q of [p.since, p.day]) if (q?.b === id) { const L = before(p, q).branches.was.ops; Object.assign(q, { b: 'main', n: 0, lost: L }); }      // changes are counted from it: its steps are kept, or there would be no before
  for (const b of Object.values(p.branches)) if (b.parent === id) b.parent = p.branches[id].parent;
  delete p.branches[id];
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

// Saving (v0.13). The browser's quick storage (localStorage, about 5 MB) is written at once. A project too big for it
// goes to the browser's database (IndexedDB) instead, and the newer of the two is the one that opens. If neither takes it,
// onSave hears false, so the person is told: an edit is never lost in silence.
// Two windows on one project: each save carries a stamp (time/window). A window with nothing unsaved follows the other's
// edits. A window that edits an older version never writes over the newer one: it keeps its own copy beside it.
const AT = KEY + '.at', COPY = KEY + '.copy.', win = rid('t'); let hear = () => {}, other = () => {}, seq = 0;
let heard = null, seen = null, last = null, mine = null;      // the stamp and text this window last read or wrote; the key of its own copy, once split
const line = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('stroom');
export const onSave = (fn) => { hear = fn; };
export const onOther = (fn) => { other = fn; 
  // the quick storage reaches another window a moment after the message does, so listen for both
  if (line) line.onmessage = (e) => { if (typeof e.data === 'string' && time(e.data) > time(seen)) heard = e.data; fn('news'); };
  window.addEventListener('storage', (e) => { if (e.key === AT && e.newValue) fn('news'); }); };      // 'news': another window saved; 'split': this one now keeps a copy
export const isSplit = () => !!mine;
const tell = (rev = 1) => line?.postMessage(rev), time = (r) => parseInt(r, 10) || 0;
const stamp = () => { try { return localStorage.getItem(AT); } catch (e) { return null; } };
const db = () => new Promise((ok, no) => { const r = indexedDB.open('stroom', 1); r.onupgradeneeded = () => r.result.createObjectStore('projects'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); });
const tx = async (mode, fn) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('projects', mode), q = fn(t.objectStore('projects')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };

export function save(p) {
  const text = JSON.stringify(p); if (text === last) return;      // nothing new: looking around must not write
  if (mine) { keep(text); return; }
  const now = time(heard) > time(stamp()) ? heard : stamp(); if (now && now !== seen && time(now) >= time(seen)) { split(text); return; }
  const rev = `${Math.max(Date.now(), time(seen) + 1)}/${win}`, n = ++seq;
  try { localStorage.setItem(KEY, text); localStorage.setItem(AT, rev); seen = rev; last = text; hear(true); tell(rev); if (text.length > BIG) safe(rev, text); return; } catch (e) { /* too big, or blocked */ }
  last = text; let late = false;
  tx('readwrite', (s) => { const q = s.get(KEY); q.onsuccess = () => { const r = q.result; if (r && r.rev && r.rev !== seen && !r.rev.endsWith(win) && time(r.rev) > time(seen)) late = true; else s.put({ at: time(rev), rev, text }, KEY); }; return q; }).then(() => {
    if (late) { if (!mine) split(text); return; }
    if (n !== seq) return;
    seen = rev; try { localStorage.removeItem(KEY); localStorage.setItem(AT, rev); } catch (e) { /* the database's own stamp still guards it */ }
    hear(true); tell(rev);
  }, () => { if (n === seq) { last = null; hear(false); } });
}
// The browser keeps the quick storage in memory and writes a big project to disk minutes later, so a crash would lose those
// minutes. The database is on disk within a second or two: a big project goes there as well, the latest one at a time.
const BIG = 200000; let queued = null, writing = false;
async function safe(rev, text) {
  queued = { at: time(rev), rev, text }; if (writing) return; writing = true;
  while (queued) { const q = queued; queued = null; try { await tx('readwrite', (s) => { const g = s.get(KEY); g.onsuccess = () => { if (!(g.result?.at > q.at)) s.put(q, KEY); }; return g; }); } catch (e) { /* the quick storage still has it */ } }
  writing = false;
}
function split(text) { mine = COPY + win; keep(text); other('split'); }
function keep(text, key = mine) {
  last = text; const n = ++seq, at = Date.now();
  return tx('readwrite', (s) => s.put({ at, text }, key)).then(() => { if (n === seq) hear(true); tell(); return true; }, () => {
    try { localStorage.setItem(key, JSON.stringify({ at, text })); if (n === seq) hear(true); return true; } catch (e) { if (n === seq) { last = null; hear(false); } return false; }
  });
}
// the newest stored version: { rev, text }
async function newest() {
  let a = null, rev = stamp(), b = null;
  try { a = localStorage.getItem(KEY); } catch (e) { /* blocked */ }
  try { b = await tx('readonly', (s) => s.get(KEY)); } catch (e) { /* no database */ }
  const B = b && { rev: b.rev || String(b.at), text: b.text }, A = a && { rev, text: a };
  for (const r of B && (!A || b.at >= time(rev)) ? [B, A] : [A, B]) try { if (r) return { ...r, p: JSON.parse(r.text) }; } catch (e) { /* damaged: try the other */ }
  return null;
}
export async function load() { const r = await newest(); if (!r) return null; seen = r.rev; last = r.text; opened = time(r.rev); return r.p; }
// What another window saved since, if this one may follow: it has nothing of its own that isn't saved.
export async function news(now) { if (mine || (stamp() === seen && (!heard || time(heard) <= time(seen)))) return null; const r = await newest(); return r && time(r.rev) > time(seen) && JSON.stringify(now()) === last ? r : null; }
export function follow(r, p) { seen = r.rev; opened = time(r.rev); last = JSON.stringify(p); }
// the kept copies, newest first (not this window's own)
export async function copies() {
  let out = [];
  try { out = await tx('readonly', (s) => { const all = []; s.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { if (String(c.key).startsWith(COPY)) all.push({ key: c.key, at: c.value.at, text: c.value.text }); c.continue(); } }; return { get result() { return all; } }; }); } catch (e) { /* no database */ }
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(COPY)) out.push({ key: k, ...JSON.parse(localStorage.getItem(k)) }); } catch (e) { /* blocked */ }
  return out.filter((c) => c.key !== mine).sort((a, b) => b.at - a.at);
}
export async function dropCopy(key) { try { localStorage.removeItem(key); } catch (e) { /* blocked */ } try { await tx('readwrite', (s) => s.delete(key)); } catch (e) { /* no database */ } }
// Open a version in place of the saved one. The saved one is put aside as a copy first; if that fails, nothing changes.
// a drawing nothing was drawn in yet, with no name and no site: there is nothing in it to keep
const nothing = (text) => { try { const p = JSON.parse(text), B = Object.values(p.branches); return !p.name && !p.compartments?.site?.ops?.length && !p.compartments?.site?.data && B.length === 1 && !B[0].ops.length && (p.levelOrder?.length ?? 1) < 2; } catch (e) { return false; } };
export async function swapIn(text, key) {
  const r = await newest(); if (r && r.text !== text && !nothing(r.text) && !(await keep(r.text, COPY + rid('t')))) return false;
  seen = stamp() || r?.rev || null; opened = 0; heard = null; last = null; const was = mine; mine = null; const p = JSON.parse(text); save(p); if (key || was) await dropCopy(key || was); return p;
}
// Leave this window's copy where it is and go back to the saved version.
export async function leaveSplit() { mine = null; return load(); }
export function loadOldSite() { try { const t = localStorage.getItem(OLD); const p = t && JSON.parse(t); return p && p.compartments && p.compartments.site || null; } catch (e) { return null; } }

// Diff two analyses as plain sentences, from the first to the second. here: the second is the version that is open, and the words say so. sa, sb: the two states, for what no analysis knows about (the shapes).
export function diffSentences(A, B, sa = null, sb = null, here = false) {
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
  for (const [k, c] of kb) if (!ka.has(k)) out.push(`New ${c.level === 'hard' ? 'problem' : c.level === 'code' ? 'code note' : 'warning'}: ${c.msg}.`);
  const ea = Math.round(A.metrics.efficiency * 100), eb = Math.round(B.metrics.efficiency * 100);
  if (ea !== eb) out.push(`Efficiency ${ea}% to ${eb}%.`);
  if (A.metrics.newRisers !== B.metrics.newRisers) out.push(`New plumbing risers ${A.metrics.newRisers} to ${B.metrics.newRisers}.`);
  out.push(...partSentences(sa, sb, here), ...shapeSentences(sa?.shapes, sb?.shapes)); if (out.length) return out;
  if (!sa || !sb) return ['No difference in rooms, checks or metrics.'];
  return [isSame(sa, sb) ? 'No difference: the two are drawn the same.' : 'Something small is different that this list has no words for yet.'];      // never "the same" of two that are not
}
