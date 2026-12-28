// desk.js: what the Lights tool keeps while it is open, and the steps it makes (2026-12-27). The planner (app.js) hands it the drawing; the tray (studio/lightstray.js) and the list ask it.
import { goodOf } from '../goods.js';
import { RULES } from '../rules.js';
import { SWITCH, isLamp, isSwitch, isLighting, wired, lampOf, legsOf, legsUsed, legFor, nextLeg, okLeg, schedule, midOf, sayOf } from './lamps.js';
import { lightOf } from './calc.js';
import { gridOps, islandOps, mirrorOps, switchOps, roomAt } from './layout.js';
import { paintLights } from './plan.js';

// app: { state(), A(), now() (what is shown), ui, levels() [{ id, name, s }] the lowest first, level(), commit, previewOp, drop, paint, arm, disarm, select, toast, dark() }
export function lightDesk(app) {
  const { ui } = app, D = ui.lights = { on: false, look: 'marks', plane: RULES.workPlane.value, night: false, dim: {}, exposure: 1, offer: null };
  const S = () => ({ id: app.level(), others: app.levels().filter((l) => l.id !== app.level()) }), legs = (s = app.state()) => legsOf(s, S().id, S().others);
  // how bright a leg is in the picture: 0 off, 1 full. Only a way of looking: nothing of it is in the drawing. key: level and letter
  const levelOf = (leg, id = app.level()) => D.dim[`${id}|${leg || ''}`] ?? 1, dimOf = (f, id) => levelOf(f.leg, id);
  let kept = null; const map = (c = app.now()) => { const key = JSON.stringify([D.plane, D.dim]); if (!kept || kept.A !== c.A || kept.key !== key) kept = { A: c.A, key, G: lightOf(c.s, c.A, { plane: D.plane, dim: (f) => dimOf(f) }) }; return kept.G; };
  let listed = null; const rows = (s = app.state()) => { const L = app.levels(), id = app.level(), key = L.map((l) => l.s); if (!listed || listed.s !== s || listed.key.some((q, i) => q !== key[i])) listed = { s, key, R: schedule(L.map((l) => (l.id === id ? { ...l, s } : l)), id) }; return listed.R; };
  // the room things are laid out in: the one that was tapped, the one of what is picked, or the only one there is
  const room = () => { const A = app.A(), p = ui.roomPt; if (p) { const r = roomAt(A, ...p); if (r) return r; } const id = [...ui.selSet][0], f = id && A.furn.find((q) => q.f.id === id); if (f?.room) return f.room; const R = A.rooms.filter((r) => !r.out && !r.open); return R.length === 1 ? R[0] : null; };
  const wear = (op) => { for (const o of op.t === 'batch' ? op.ops : [op]) if (o.t === 'addFurn' && !o.leg && isLighting(o) && (wired(o) || isSwitch(o))) { const s = app.state(), p = [o.x + (o.rot % 2 ? o.d : o.w) / 12, o.y + (o.rot % 2 ? o.w : o.d) / 12], leg = (o.sym === SWITCH && D.forLeg) || legFor(s, app.A(), o.sym, p, S()); o.leg = leg; } D.forLeg = null; return op; };
  const set = (ids, more, label) => { const s = app.state(), ops = ids.map((id) => s.furn[id]).filter((f) => f && !f.lock).map((f) => ({ t: 'setFurn', id: f.id, type: f.type, set: more(f) })); if (!ops.length) return false; return app.commit(ops.length === 1 ? { ...ops[0], label } : { t: 'batch', ops, label }); };
  const api = {
    D, legs, map, rows, room, dimOf, levelOf, wear, S,
    get on() { return D.on; }, begin() { D.on = true; app.paint(); }, end() { D.on = false; api.leave(); D.look = 'marks'; app.paint(); },
    look(k) { D.look = k; app.paint(); }, plane(v) { D.plane = v; app.paint(); },
    dim(leg, v, id = app.level()) { D.dim = { ...D.dim, [`${id}|${leg}`]: v }; if (v === 1) delete D.dim[`${id}|${leg}`]; app.paint(); app.show?.(); },
    picked: () => [...ui.selSet].map((id) => app.state().furn[id]).filter(isLighting),
    // placing: a kind of light stays in the hand until Esc. With lights picked, a switch goes on their leg
    put(sym) { api.leave(); const g = goodOf(sym), [, w, d, h] = g.sizes[0], mine = sym === SWITCH ? api.picked().filter(isLamp) : []; let leg = null; if (mine.length) { const L = new Set(mine.map((f) => f.leg)); leg = L.size === 1 && mine[0].leg ? mine[0].leg : nextLeg(legsUsed(app.state(), S().id, S().others)); if (L.size > 1 || !mine[0].leg) set(mine.map((f) => f.id), () => ({ leg }), `Put ${mine.length} lights on switch ${leg}`); }
      const more = D.next?.[sym]; app.arm({ key: `lights:${sym}`, name: g.n, again: true, piece: { type: 'block', sym, name: g.n, w, d, h, ...(sym === SWITCH ? { z: RULES.switchAt.value - h / 2 } : g.z != null ? { z: g.z } : {}), ...(more ? { light: more } : {}) }, put(op) {
        // a switch put down on one that is there: the lights go on that one, and there is no second
        if (sym === SWITCH && leg) { const o = op.t === 'batch' ? op.ops.find((q) => q.t === 'addFurn') : op, had = app.A().furn.find((q) => isSwitch(q.f) && q.f.leg && Math.hypot(midOf(q)[0] - o.x - 0.2, midOf(q)[1] - o.y - 0.2) < 1.2); if (had) return { t: 'batch', label: `Put ${mine.length} light${mine.length === 1 ? '' : 's'} on switch ${had.f.leg}`, ops: mine.map((f) => ({ t: 'setFurn', id: f.id, type: f.type, set: { leg: had.f.leg } })) }; D.forLeg = leg; }
        return wear(op);
      } }); },
    // what is set at the knobs goes to the lights picked, or to the next one of its kind
    lamp(more, label) { const L = api.picked().filter(isLamp); if (L.length) return set(L.map((f) => f.id), (f) => { const n = { ...(f.light || {}), ...more }; for (const k of Object.keys(n)) if (n[k] == null) delete n[k]; if ('beam' in more && !lampOf(f).beam) delete n.beam; return { light: Object.keys(n).length ? n : null }; }, label); return null; },
    leg(ids, leg) { if (leg && !okLeg(leg)) return app.toast('Type one or two letters, like a or ab'); return set(ids, () => ({ leg: leg || null }), leg ? `Put on switch ${leg}` : 'Taken off its switch'); },
    fresh: () => nextLeg(legsUsed(app.state(), S().id, S().others)),
    kind(id, sw) { return set([id], () => ({ sw: sw || null }), { dim: 'A switch that dims', sensor: 'A switch that senses who comes in' }[sw] || 'A plain switch'); },
    // a switch whose lights are on another level. The letter is one of that level
    of(id, to, leg) { return set([id], () => ({ of: to || null, leg: leg || null }), to ? 'Works the lights of another floor' : 'Works the lights of this floor'); },
    wordOf(f) { const L = legs(); if (f.of && f.of !== app.level()) { const o = app.levels().find((l) => l.id === f.of), M = o && legsOf(o.s, o.id, app.levels().filter((l) => l !== o)); return sayOf(f, M?.get(f.leg)); } return sayOf(f, L.get(f.leg)); },
    // the light a room is meant to have, where a person says it
    aim(rm, fc) { return app.commit({ t: 'setRoom', id: rm.said?.id || app.rid('rm'), x: rm.label.x, y: rm.label.y, set: { fc }, label: fc ? `${rm.name}: aim for ${fc} fc` : `${rm.name}: the usual light` }); },
    // ---------- what it offers ----------
    offer(k, more = {}) { const s = app.state(), A = app.A(), rm = room(), had = D.offer; D.offer = null; if (had) app.drop(); if (!rm) { app.toast('Tap a room first'); return null; } const q = k === 'grid' ? gridOps(s, A, rm, { S: S(), ...more }) : k === 'island' ? islandOps(s, A, rm, { S: S(), picked: [...ui.selSet][0], ...more }) : k === 'mirror' ? mirrorOps(s, A, rm, { S: S() }) : switchOps(s, A, rm, { S: S(), both: k === 'both' }); if (q.no) { app.toast(q.no); return null; } D.offer = { ...q, k, room: rm.id, op: { t: 'batch', ops: q.ops, label: q.label } }; app.previewOp(D.offer.op); return D.offer; },
    take() { const q = D.offer; if (!q) return; D.offer = null; app.drop(); app.commit(q.op); app.select(q.ids); return q; }, leave() { if (!D.offer) return false; D.offer = null; app.drop(); return true; },
    // ---------- drawing it ----------
    paint(g, X, Y, scale, c, more = {}) { const q = S(); return paintLights(g, { X, Y, S: scale, s: c.s, A: c.A, id: q.id, others: q.others, rows: rows(c.s), map: D.look === 'map' ? map(c) : null, sel: D.offer ? new Set(D.offer.ids) : ui.selSet, dark: app.dark(), off: new Set(Object.entries(D.dim).filter(([k, v]) => !v && k.startsWith(`${q.id}|`)).map(([k]) => k.slice(q.id.length + 1))), legOf: (f) => { const o = app.levels().find((l) => l.id === f.of); return o && legsOf(o.s, o.id, app.levels().filter((l) => l !== o)).get(f.leg); }, ...more }); },
  };
  return api;
}
