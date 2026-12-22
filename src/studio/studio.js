// studio.js: the planner's screen (2026-12-21). The drawing has the whole window. One bar of tools stands under it and two small pills over it, all
// clear glass; everything else comes when it is asked for and goes when it is done.
//
// It edits nothing itself. Everything it does goes through the planner (api, made at the end of app.js), so undo, versions, saving and the checks
// are the same whoever asks. The planner tells it when to look again: places() before a drawing, painted() after it, sync() when something changed,
// held() when something was picked, forked() when there are suggestions, opened() when an elevation opens or closes.
import { Names } from './names.js';
import { setFine } from '../render.js';
import { h, read, write, clamp } from './dom.js';
import { icon, ICONS } from './icons.js';
import { Optic } from './optic.js';
import { current } from './params.js';
import { Gaps } from './gap.js';
import { studioTips } from './tips.js';
import { force } from './prefs.js';
import { setSound, sounding, tick } from './sound.js';
import { choose, at, cost, free } from './seat.js';
import { touches } from './place.js';
import { Card } from './card.js';
import { Shelf } from './shelf.js';
import { Find } from './find.js';
import { SelectTray, WallTray, OpeningTray, StairTray, TurnTray, LightTray, CheckTray, ViewTray, HistoryTray } from './trays.js';
Object.assign(ICONS, {
  alone: { t: 'Only the drawing', c: 'M3.5 4.5h17v15h-17z', d: 'M8 16h8', f: 1 }, solid: { t: 'Solid panels', c: 'M6 8.5h12v7H6z', s: 'M2.5 5.5H21.5M2.5 12H6M18 12h3.5M2.5 18.5h19', f: 1 },
  still: { t: 'No motion', c: 'M8 6h2.6v12H8zM13.4 6H16v12h-2.6z', f: 1 }, check: { t: 'Check', s: 'M5.2 18a8.5 8.5 0 1 1 13.6 0M12 13.4l3.6-5', c: 'M10.4 14a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z', f: 1 },
  back: { t: 'Back', c: 'M14.5 6l-6 6l6 6' }, next: { t: 'Next', c: 'M9.5 6l6 6l-6 6' }, sound: { t: 'Click sounds', c: 'M4 9.5h3.6L12 5.5v13l-4.4-4H4z', s: 'M15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.4 7.4 0 0 1 0 10.4' }, way: { t: 'Move', c: 'M4 12h14M13 6.5l5.5 5.5l-5.5 5.5' },
  lock: { t: 'Lock', c: 'M5.5 10.5h13v9.5h-13z', s: 'M8.5 10.5V7.6a3.5 3.5 0 0 1 7 0v2.9', f: 1 }, hide: { t: 'Hide', s: 'M3 12c2.4-4 5.4-6 9-6s6.600 2 9 6c-2.400 4-5.400 6-9 6s-6.600-2-9-6z', c: 'M4.500 19.500L19.500 4.500' }, group: { t: 'Group', c: 'M4 4h9v9H4zM11 11h9v9h-9z', f: 1 },
  split: { t: 'Split', c: 'M3 12h6.500M14.500 12H21', s: 'M12 4v16' }, trim: { t: 'Trim', c: 'M3 12h9', s: 'M12 4v16', d: 'M12 12h9' }, extend: { t: 'Extend', c: 'M3 12h11', s: 'M20 4v16', d: 'M14 12h6' }, levels: { t: 'Levels', c: 'M4 18h16M4 12h16M4 6h16' }, open: { t: 'Open a file', c: 'M3.500 18.500V6h6l2 2.500h9v10z' }, save: { t: 'Save to a file', c: 'M12 4v11M7.500 10.500L12 15l4.500-4.500', s: 'M4 19.500h16' },
  history: { t: 'History', s: 'M12 7.500V12l3.200 2', c: 'M4.600 9.200A8 8 0 1 1 4 12M4.400 4.800l.2 4.400l4.400-.2' }, fork: { t: 'Versions', c: 'M7 4v16M7 13c0-4 10-2 10-7', s: 'M14.500 6a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0-5 0z' }, play: { t: 'Play', c: 'M8 5.500l10 6.500-10 6.500z', f: 1 }, pause: { t: 'Pause', c: 'M8 6h2.600v12H8zM13.400 6H16v12h-2.600z', f: 1 }, help: { t: 'Keys', c: 'M3.500 7h17v10.500h-17z', s: 'M7 10.500h.01M10.300 10.500h.01M13.600 10.500h.01M17 10.500h.01M8 14h8' }, picture: { t: 'Save a picture', c: 'M3.500 5h17v14h-17z', s: 'M4 16l5-5 4 4 2.500-2.500L20 17' }, cut: { t: 'Cut open', c: 'M4 19.500v-7h16v7z', d: 'M4 12.500V5h16v7.500', f: 1 }, whole: { t: 'Whole building', c: 'M5 20V4h14v16z', s: 'M5 9.300h14M5 14.600h14', f: 1 }, apart: { t: 'Pull apart', c: 'M4 6h16M4 12h16M4 18h16', d: 'M12 6v12' }, room: { t: 'Rooms', c: 'M4 5h16v14H4z', s: 'M12 5v6M12 15v4' }, pin: { t: 'Site', c: 'M12 20.500c4.500-5 6.300-8 6.300-10.700a6.300 6.300 0 1 0-12.600 0c0 2.700 1.800 5.700 6.300 10.700z', s: 'M9.800 9.800a2.200 2.200 0 1 0 4.400 0a2.200 2.200 0 1 0-4.400 0z' }, style: { t: 'Drawing style', c: 'M5 19l1-4L16 5l3 3L9 18z', s: 'M13.500 7.500l3 3' }, words: { t: 'Room names', c: 'M5 6h14M12 6v12.500', s: 'M9.500 18.500h5' }, idea: { t: 'Suggestions', c: 'M9 17.500h6M10 20.500h4', s: 'M9 17.500c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8' }, flip: { t: 'Open the other way', c: 'M4 18h16', s: 'M7 18V6a12 12 0 0 1 10 12' },
});
export const MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3.500" y="3.500" width="17" height="17"/><path d="M12.500 3.500v6.200M12.500 15v5.500M3.500 12.200H9"/></g></svg>';
export const PAPER = '#ecebe8';
const TOOLS = [['select', 'Select', 'select', 'V'], ['wall', 'Wall', 'wall', 'W'], ['opening', 'Opening', 'arch', 'O'], ['stairs', 'Stairs', 'stair', 'T'], ['furniture', 'Furniture', 'sofa', 'P'], ['turn', 'Turn', 'rotate', 'M'], ['light', 'Light', 'sun', 'L'], ['check', 'Check', 'check', 'K']];
const TRAY = { select: SelectTray, wall: WallTray, opening: OpeningTray, stairs: StairTray, turn: TurnTray, light: LightTray, check: CheckTray, view: ViewTray, history: HistoryTray };
const TITLES = { site: 'Site', rooms: 'Rooms', level: 'This level', checks: 'Everything found', ideas: 'Suggestions', versions: 'Versions', all: '' };
const LINES = new Set(['wall', 'arc', 'curve', 'circle']);
export const nice = (t) => String(t || '').split(',')[0].toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

export class Studio {
  constructor(api) {
    this.api = api; this.dark = read('dark', false); const sig = { signal: (this.ac = new AbortController()).signal };
    this.stage = h('div', { id: 'studio', class: `stage shell studio tactile${this.dark ? ' dark' : ''}` }); this.note = h('div', { id: 'say', class: 'say', role: 'status' }); document.body.append(this.stage, this.note); document.body.classList.toggle('night', this.dark);
    setFine(true); api.ui.names = new Names(); api.ui.lens.sight = false; this.plan = api.cv; this.plan.getContext('2d').strokeText = () => {};      // the room names have no outline
    this.seen = document.createElement('canvas'); this.was = document.createElement('canvas');      // the last frame of the 3D view, which cannot be read back once it is shown
    this.glass = new Optic(this.stage, () => this.source(), { params: { ...current, mode: this.dark ? 'light' : 'dark' }, impl: 'optic' }); this.stage.prepend(this.glass.cv); this.glass.onadapt = () => { this.gaps?.fresh(); this.rested(); };
    this.tip = studioTips(this.stage, sig.signal, () => this.standing(true)); this.facade = { inset: () => this.inset(), painted: (cv) => this.painted(cv), sync: () => this.tray?.sync(), take: (box) => this.take(box) };
    // the panels the planner fills (its site, levels, rooms, checks, suggestions and versions) are shown in the Studio's own glass
    this.store = h('div', { hidden: true }); this.all = h('div', { id: 'projAll', class: 'old' }); this.store.append(this.all); document.body.append(this.store); this.bodies = { ideas: document.getElementById('forks'), versions: document.getElementById('branches'), more: document.getElementById('sel') };
    this.build(sig); this.gaps = new Gaps(this.stage, () => this.source(), () => [...this.glass.panels.keys()]); document.documentElement.classList.toggle('calm', !!(force.calm = read('force-calm', false))); force.solid = read('force-solid', false);
    addEventListener('keydown', (e) => this.key(e), { ...sig, capture: true }); addEventListener('pointerdown', (e) => { this.stage.classList.remove('tabbed'); if ((this.menuP || this.cmd) && !e.target.closest?.('.menu-p, .find-p, .views, .home')) { this.shutMenu(); this.shutFind(); } }, { ...sig, capture: true });
    this.plan.addEventListener('contextmenu', (e) => { e.preventDefault(); }, sig);
  }
  // ---- what lies under the glass ----
  get mode() { return this.api.elev ? 'elev' : this.api.ui.in3d ? 'axon' : 'plan'; }
  source() { return this.api.elev && this.face ? this.face : this.api.ui.in3d && this.seen.width > 1 ? this.seen : this.plan; }
  // white ink: at night, except on a sheet, which is paper; and in 3D when its own style is a dark one
  get white() { const { ui } = this.api; return ui.in3d && !this.api.elev ? this.dark || !!ui.look?.dark : ui.sheet && !this.api.elev ? !!ui.look?.dark : this.dark; }
  get turned() { const { ui } = this.api; return this.dark && !(ui.in3d && !this.api.elev && ui.look?.dark) && !(ui.sheet && !this.api.elev); }
  // the drawing gets its paper, and at night it is turned: light for dark, with every colour kept
  dress(cv, copy = null) {
    const g = cv.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none';
    if (!copy) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = PAPER; g.fillRect(0, 0, cv.width, cv.height); }
    if (this.turned) { const w = this.was; if (w.width !== cv.width || w.height !== cv.height) { w.width = cv.width; w.height = cv.height; } w.getContext('2d').drawImage(cv, 0, 0); g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'hue'; g.drawImage(w, 0, 0); } g.restore();
  }
  places() { const { ui, cv } = this.api, W = cv.clientWidth, H = cv.clientHeight; const sh = ui.sheet, d = this.dock ? this.rect(this.dock).w : 560; ui.attrAt = sh ? [W - 40, 110] : [W - 18, H - 26, W / 2 - d / 2 - 34]; ui.northAt = [W - 44, H - (sh ? 96 : 78)]; ui.unmarked = this.trayK !== 'check'; }
  painted(cv = this.plan) { if (cv !== this.plan) this.face = cv; if (cv === this.plan && this.api.ui.sheet) { /* it has paper of its own */ } this.dress(cv); if (this.source() !== cv) return; this.after(); }
  after() { this.follow(); this.glass.fresh = true; this.glass.paint(); clearTimeout(this.rest); this.rest = setTimeout(() => this.glass.adapt(), 120); }
  frame(cv) { const s = this.seen; if (s.width !== cv.width || s.height !== cv.height) { s.width = cv.width; s.height = cv.height; } s.getContext('2d').drawImage(cv, 0, 0); if (this.turned) this.dress(s, true); if (this.mode === 'axon') this.after(); }
  // black ink in light, white ink in dark
  turn() { const mode = this.white ? 'light' : 'dark', { stage, glass } = this; if (glass.params.mode === mode && stage.classList.contains('dark') === this.white) return; stage.classList.add('turning'); stage.classList.toggle('dark', this.white); document.body.classList.toggle('night', this.dark); document.body.classList.toggle('turned3d', this.turned); glass.mode = mode; glass.set({ ...glass.params, mode }); this.lib?.reink(); this.tray?.ink(); this.gaps?.fresh(); setTimeout(() => stage.classList.remove('turning'), 60); }
  setDark(v) { this.dark = v; write('dark', v); document.body.classList.toggle('night', v); document.body.classList.toggle('turned3d', this.turned); if (this.mode === 'elev') this.api.elev.paint(); this.api.paint(); if (this.mode === 'axon') this.api.renderAll(); this.turn(); this.sync(); }
  // ---- parts ----
  panel(cls, role, kids = [], o = {}) { const el = h('div', { class: `panel ${cls}` }, ...[kids].flat()); if (o.label) { el.setAttribute('role', o.as || 'group'); el.setAttribute('aria-label', o.label); } this.stage.append(el); this.glass.add(el, { role, ...(o.glass ? { params: o.glass } : {}) }); (this.ro ||= new ResizeObserver(() => this.stood())).observe(el); return el; }
  drop(el) { if (!el) return; this.ro?.unobserve(el); this.glass.remove(el); el.remove(); }
  button(name, tip, f, { key = '', on = null, size = 22, id = null } = {}) { const b = h('button', { class: 'b', id, html: icon(name, { size }), 'data-tip': tip, 'data-key': key, 'aria-label': tip, onclick: f }); if (on) { (this.lamps ||= []).push([b, on]); b.setAttribute('aria-pressed', 'false'); } return b; }
  rect(el) { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
  build() {
    const b = (...a) => this.button(...a), S = this.api; this.undoB = b('undo', 'Undo', () => S.undo(), { key: '⌘Z', size: 21, id: 'sUndo' }); this.redoB = b('redo', 'Redo', () => S.redo(), { key: '⇧⌘Z', size: 21, id: 'sRedo' });
    this.home = this.panel('home', 'text', [h('button', { class: 'job', id: 'sJob', 'aria-haspopup': 'menu', 'data-tip': 'Site, files and versions', onclick: () => this.menu('job') }, h('span', { class: 'mk', html: MARK }), (this.job = h('b', {}))), h('button', { class: 'job lvl', id: 'sLevel', 'aria-haspopup': 'menu', 'data-tip': 'Levels', onclick: () => this.menu('level') }, (this.where = h('span', { class: 'quiet' }))), this.undoB, this.redoB], { label: 'Drawing' });
    this.view = this.panel('views', 'icon', [b('plan', 'Plan', () => this.go('plan'), { key: '1', on: () => this.mode === 'plan', id: 'sPlan' }), b('elevation', 'A wall, square on', () => this.go('elev'), { key: '2', on: () => this.mode === 'elev', id: 'sElev' }), b('axon', '3D', () => this.go('axon'), { key: '3', on: () => this.mode === 'axon', id: 's3d' }), h('i', { class: 'rule' }), b('search', 'Find a tool, a piece or a command', () => this.find(), { key: '/', on: () => !!this.cmd, id: 'sFind' }), b('more', 'View, pictures and files', () => this.menu('more'), { on: () => this.menuK === 'more', id: 'sMore' })], { label: 'View' });
    this.B = TOOLS.map(([k, t, ic, key]) => h('button', { class: 'ti', 'data-k': k, 'data-key': key, 'aria-label': t, 'aria-pressed': 'false', onclick: () => { tick(); this.use(k); } }, h('span', { html: icon(ic, { size: 25 }) }), h('span', {}, t))); this.badgeN = h('span', { class: 'bdg', hidden: true }); this.B.at(-1).append(this.badgeN); this.B.forEach((q, i) => (q.tabIndex = i ? -1 : 0));
    this.dock = this.panel('dock', 'icon', this.B, { label: 'Tools', as: 'toolbar' }); this.dock.addEventListener('keydown', (e) => { const i = this.B.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (i < 0) return; if (d) { e.preventDefault(); e.stopPropagation(); this.B[i].tabIndex = -1; const n = this.B[(i + d + this.B.length) % this.B.length]; n.tabIndex = 0; n.focus(); } if (e.key === 'ArrowUp' && this.trayP) { e.preventDefault(); e.stopPropagation(); this.trayP.querySelector('[role=radio][tabindex="0"], [role=slider], button')?.focus(); } });
    this.ctx = this.panel('ctx', 'text', [], { label: 'What is picked' }); this.ctx.hidden = true; this.card = new Card(this);
    this.bead = h('button', { class: 'bead', hidden: true, 'data-tip': 'Bring the tools back', 'data-key': '\\', 'aria-label': 'Bring the tools back', html: MARK, onclick: () => this.alone(false) }); this.stage.append(this.bead);
  }
  at(k) { return this.B.find((b) => b.dataset.k === k); }
  say(t) { if (!t) return; const s = this.note; s.textContent = t; s.classList.add('on'); clearTimeout(this.saying); this.saying = setTimeout(() => s.classList.remove('on'), clamp(t.length * 55, 1800, 9000)); }
  // ---- what the planner tells it ----
  sync() {
    const S = this.api; if (!S.A || !this.home) return; for (const [b, on] of this.lamps) b.setAttribute('aria-pressed', `${!!on()}`);
    const d = S.site, name = d ? nice(d.lot?.address || d.query?.matched || (d.lot ? `Lot ${d.lot.id}` : 'Site')) : 'New drawing'; this.job.textContent = name; this.job.parentElement.setAttribute('aria-label', `${name}. Site, files and versions`); this.where.textContent = S.level.name; this.where.parentElement.setAttribute('aria-label', `${S.level.name}. Levels`);
    const [n, of] = S.steps; this.undoB.disabled = !n; this.redoB.disabled = n >= of; const m = this.mode, k = this.trayK;
    for (const b of this.B) { const q = b.dataset.k, on = q === 'furniture' ? !!this.libP : k ? k === q : q === 'select' && !this.libP && S.ui.tool === 'select' && m === 'plan'; b.setAttribute('aria-pressed', `${on}`); b.setAttribute('aria-expanded', `${q === 'furniture' ? !!this.libP : k === q}`); }
    this.count = S.problems().length; this.badgeN.hidden = !this.count; this.badgeN.textContent = this.count > 99 ? '99+' : this.count; this.at('check').setAttribute('aria-label', this.count ? `Check. ${this.count} to look at` : 'Check');
    // drawing with a tool that was chosen by its key opens its tray; a drawing tool put away closes it
    const t = S.ui.tool; if (LINES.has(t) && k !== 'wall') this.open('wall'); else if ((t === 'stair' || t === 'lift') && k !== 'stairs') this.open('stairs');
    this.tray?.sync(); this.start(); this.turn(); if (this.menuK === 'level') this.levels(); this.stood();
  }
  forked() { this.tray?.sync(); if (this.sheetK === 'ideas') this.stood(); }
  held() { if (!this.card) return; this.card.show(); this.tray?.sync(); this.start(); this.stood(); }
  // an elevation opened or closed
  opened(e) { document.body.classList.toggle('facing', !!e); if (e) { this.shutTray(true); this.open('opening'); } else { this.face = null; this.hold?.remove(); for (const p of this.parts || []) p.remove(); this.hold = this.parts = null; if (this.trayK === 'opening') this.shutTray(); } this.sync(); this.glass.changed(); }
  // the fields, the outlines and the arrangements of an elevation stand in the Opening tray
  take(box) { const q = (s) => box.querySelector(s); this.parts = [q('#evP'), q('#evS'), q('.ev-up'), q('#evO'), q('#evIn')]; this.store.append(this.hold = h('div', { hidden: true }, ...this.parts.slice(0, 4))); }
  // ---- views ----
  go(m, target) {
    const S = this.api, now = this.mode; this.shutMenu(); this.shutFind(); if (m === now) return m === 'elev' ? S.elev.close() : undefined; if (S.placing) S.disarm(); this.shutShelf();
    if (now === 'elev') S.elev.close(); if (m === 'axon') { this.shutTray(true); S.toggle3D(); if (S.v3d) S.v3d.onframe = (cv) => this.frame(cv); if (S.ui.in3d) this.open('view'); }
    if (m === 'plan' && S.ui.in3d) { this.shutTray(true); S.toggle3D(); } if (m === 'elev') { if (S.ui.in3d) S.toggle3D(); const id = target || S.facing(); if (!id) { this.sync(); return this.say('Draw a solid wall first, then look at it square on'); } S.showElevation(id); }
    this.held(); this.sync(); this.glass.changed();
  }
  // ---- trays ----
  use(k, keep = false) {
    const S = this.api; this.shutMenu(); this.shutFind(); this.shutSheet(); if (k === 'furniture') return this.furnish(); if (this.trayK === k) { if (!keep) { if (k === 'opening' && this.mode === 'elev') return S.elev.close(); this.shutTray(); S.setTool('select'); this.sync(); } return; }
    if (k !== 'opening' && this.mode === 'elev') S.elev.close(); if (this.mode === 'axon' && k !== 'view' && k !== 'history') { this.shutTray(true); S.toggle3D(); }
    if (S.placing) S.disarm(); this.open(k); if (k === 'wall' && !LINES.has(S.ui.tool) && !S.held('wall')) S.setTool('wall'); else if (k === 'stairs' && !['stair', 'lift'].includes(S.ui.tool) && !S.held('stair')) S.setTool('stair'); else if (!['wall', 'stairs'].includes(k) && S.ui.tool !== 'select') S.setTool('select'); this.sync();
  }
  open(k) { this.shutTray(true); this.shutShelf(); this.trayK = k; const T = (this.tray = new TRAY[k](this)); this.trayP = this.panel(`tac tac-${k}`, 'text', [T.el], { label: T.name || TOOLS.find((t) => t[0] === k)?.[1], glass: { frost: 6, magnify: 2, grow: false } }); T.start?.(); T.sync(); T.ink(); this.lift(); this.stand(); if (k === 'check') this.api.paint(); if (k === 'opening') this.api.elev?.paint(); this.stood(); }
  shutTray(swap = false) { if (!this.trayP) return false; const k = this.trayK, T = this.tray; T.close(); this.drop(this.trayP); this.trayP = this.tray = this.trayK = null; if (!swap) { this.lift(true); this.sync(); } if (k === 'check') this.api.paint(); this.stood(); return true; }
  // the whole plan in sight makes room for a tray and takes the room back; a view chosen by hand is left alone
  lift() { const S = this.api; if (this.mode !== 'plan') return; const now = { ...(this.goal || S.view) }, was = this.kept_; const same = (a, b) => a && Math.abs(a.scale - b.scale) < 0.02 && Math.hypot(a.ox - b.ox, a.oy - b.oy) < 4; if (!same(was, now) && !same(S.fitted(this.inset(false)), now) && !S.whole(this.inset(false), now)) return; const to = S.fitted(this.inset()); this.kept_ = to; this.fly(to); }
  fly(to) { const S = this.api, v = S.view, a = { ...v }, t0 = performance.now(), slow = force.calm || matchMedia('(prefers-reduced-motion: reduce)').matches || S.ui.slow > 60; cancelAnimationFrame(this.flight); this.goal = null; const step = (t) => { const k = slow ? 1 : Math.min(1, (t - t0) / 220), e = 1 - (1 - k) ** 3; for (const q of ['scale', 'ox', 'oy']) v[q] = a[q] + (to[q] - a[q]) * e; S.ui.rounds = null; S.paint(); if (k < 1) this.flight = requestAnimationFrame(step); else { this.goal = null; S.settled(); } }; if (Math.hypot(a.ox - to.ox, a.oy - to.oy) > 1 || Math.abs(a.scale - to.scale) > 0.005) { this.goal = to; step(slow ? t0 + 1e4 : t0); } }
  // over its tool, and never farther out than the bar unless it is wider than the bar
  stand() { const p = this.trayP; if (!p) return; const W = innerWidth, b = this.rect(this.dock), t = this.at(this.trayK) ? this.rect(this.at(this.trayK)) : b, w = p.offsetWidth, c = b.x + b.w / 2, r = Math.max(0, (b.w - w) / 2); p.style.left = `${Math.round(clamp(clamp(t.x + t.w / 2, c - r, c + r) - w / 2, 10, Math.max(10, W - w - 10)))}px`; }
  inset(tray = true, face = !!this.api.elev) { const lift = tray && this.trayP ? this.trayP.offsetHeight + 104 : 0; if (face) return { l: 90, r: 130, t: 92, b: Math.max(150, lift + 44) }; return { L: 56, R: 56, top: lift ? 66 : 76, bot: Math.max(100, Math.min(innerHeight * 0.45, lift)), pad: 8 }; }
  // ---- panels that come and go ----
  shutFind() { if (!this.cmd) return false; this.drop(this.cmd); this.cmd = null; this.sync(); return true; }
  shutMenu() { if (!this.menuP) return false; this.drop(this.menuP); this.menuP = this.menuK = null; for (const [b, on] of this.lamps) b.setAttribute('aria-pressed', `${!!on()}`); this.stood(); return true; }
  shutShelf() { if (!this.libP) return false; this.lib.close(); this.drop(this.libP); this.libP = this.lib = null; this.sync(); return true; }
  shutSheet() { if (!this.sheetP) return false; const b = this.sheetP.querySelector('.sheet-b').firstElementChild; if (b) this.store.append(b); this.drop(this.sheetP); this.sheetP = this.sheetK = null; this.showing = null; const { ui } = this.api; if (ui.siteMove || ui.sitePick) { ui.siteMove = ui.sitePick = false; this.api.paint(); } this.stood(); return true; }
  furnish(q = '') { if (this.libP) return this.shutShelf(); const S = this.api; this.shutTray(true); this.shutMenu(); this.shutFind(); this.shutSheet(); if (this.mode !== 'plan') this.go('plan'); if (S.ui.tool !== 'select') S.setTool('select'); this.lib = new Shelf(this); this.libP = this.panel('shelf-p', 'text', [this.lib.el], { label: 'Furniture', glass: { frost: 1.4, magnify: 3 } }); this.lib.fill(q); this.sync(); this.lib.input.focus({ preventScroll: true }); }
  find() { if (this.cmd) return this.shutFind(); this.shutMenu(); const F = new Find(this); this.cmd = this.panel('find-p', 'text', [F.el], { label: 'Find', glass: { frost: 2.4 } }); F.fill(); this.sync(); F.input.focus(); }
  row(ic, t, f, o = {}) { return h('button', { class: 'mi', id: o.id, role: o.on == null ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': o.on == null ? null : `${!!o.on}`, disabled: !!o.off, onclick: () => { if (!o.stay) this.shutMenu(); f(); } }, h('span', { html: ic ? icon(ic, { size: 21 }) : '' }), h('span', {}, t, o.sub ? h('small', { class: 'quiet' }, o.sub) : null), o.on ? h('span', { html: icon('ok', { size: 17 }) }) : o.key ? h('kbd', { class: 'quiet' }, o.key) : null); }
  menu(k) {
    if (this.menuK === k) return this.shutMenu(); this.shutFind(); this.shutMenu(); this.shutSheet(); const S = this.api, r = (...a) => this.row(...a), hr = () => h('i', { class: 'hr' }), d = S.site, cal = S.versions; let L;
    if (k === 'job') L = [r('pin', d ? 'Site' : 'Find a real site', () => this.sheet('site'), { sub: d ? nice(d.lot?.address || d.query?.matched) : 'An address, a parcel ID or a point on the map', id: 'mSite' }), r('room', 'Rooms', () => this.sheet('rooms'), { sub: `${S.rooms().length} on this level, ${Math.round(S.A.metrics.gross).toLocaleString('en-US')} sf`, id: 'mRooms' }), hr(), r('fork', 'Versions', () => this.sheet('versions'), { sub: `${cal.name}${cal.n > 1 ? `, one of ${cal.n}` : ''}`, id: 'mVersions' }), r('history', 'History', () => this.use('history', true), { sub: `Step ${S.steps[0]} of ${S.steps[1]}`, id: 'mHistory' }), hr(), r('open', 'Open a file', () => S.openFile(), { id: 'mOpen' }), r('save', 'Save to a file', () => S.exportProject(), { sub: 'It is also kept in this browser as you draw', id: 'mSave' })];
    if (k === 'level') L = [];
    if (k === 'more') L = [r('fit', 'Fit the view', () => S.fit(), { key: '0', id: 'mFit' }), r('alone', 'Only the drawing', () => this.alone(true), { key: '\\', id: 'mAlone' }), r('night', 'Dark drawing', () => this.setDark(!this.dark), { on: this.dark, id: 'mDark' }), r('words', 'Room names', () => { S.density(); this.say(`Room names: ${S.densityName().toLowerCase()}`); }, { sub: S.densityName(), id: 'mWords' }), hr(), r('sheet', 'Drawing sheet', () => S.sheet(), { on: S.ui.sheet, id: 'mSheet' }), r('style', 'Drawing style', () => this.sheet('style'), { sub: S.styleName(), id: 'mStyle' }), r('picture', 'Save a picture', () => S.shot(), { sub: this.mode === 'axon' ? 'The 3D view' : 'The plan, at a drawing scale', id: 'mShot' }), r('export', 'Export IFC', () => S.ifc(), { sub: 'For other building programs. Experimental', id: 'mIfc' }), hr(), r('solid', 'Solid panels', () => this.set('solid'), { on: force.solid }), r('still', 'No motion', () => this.set('calm'), { on: force.calm }), r('sound', 'Click sounds', () => { setSound(!sounding()); tick(); }, { on: sounding() }), r('help', 'Keys', () => this.keys(), { key: '?', id: 'mKeys' })];
    this.menuP = this.panel(`menu-p m-${k}`, 'text', L, { label: { job: 'Drawing', level: 'Levels', more: 'View, pictures and files' }[k], as: 'menu', glass: { frost: 6 } }); this.menuK = k; if (k === 'level') this.levels(); this.sync();
    this.menuP.addEventListener('keydown', (e) => { const D = { ArrowDown: 1, ArrowUp: -1 }[e.key], B = [...this.menuP.querySelectorAll('.mi:not(:disabled)')]; if (D) { e.preventDefault(); e.stopPropagation(); B[(B.indexOf(document.activeElement) + D + B.length) % B.length].focus(); } }); if (this.stage.classList.contains('tabbed')) this.menuP.querySelector('.mi')?.focus();
  }
  // the levels, the highest first, as they stand
  levels() {
    const S = this.api, L = S.levels(), key = JSON.stringify([L.map((l) => [l.id, l.name, l.height, l.twin]), S.level.id]); if (this.menuP.dataset.key === key) return; this.menuP.dataset.key = key; const list = h('div', { class: 'lvls' }, ...[...L].reverse().map((l) => h('button', { class: 'mi lv-r', role: 'menuitemradio', 'data-level': l.id, 'aria-checked': `${l.id === S.level.id}`, onclick: () => S.switchLevel(l.id) }, h('span', { class: 'lv-n' }, String(l.index + 1)), h('span', {}, l.name, l.twin ? h('small', { class: 'quiet' }, 'the same floor as this one') : null), h('kbd', { class: 'quiet' }, l.up))));
    this.menuP.replaceChildren(list, h('i', { class: 'hr' }), this.row('levels', 'Add a level on top', () => S.addLevel(), { stay: true, sub: 'With the outside walls of the top one', id: 'mAddLevel' }), this.row('tune', 'This level', () => this.sheet('level'), { sub: 'Name, height, slab, repeat, delete', id: 'mThisLevel' })); list.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest' });
  }
  // a sheet: longer reading and exact figures, at the left
  sheet(k) {
    if (this.sheetK === k) return this.shutSheet(); this.shutSheet(); this.shutMenu(); this.shutFind(); this.sheetK = k; const S = this.api, body = k === 'versions' || k === 'ideas' ? this.bodies[k] : k === 'style' ? document.getElementById('sty') : this.all; if (body === this.all) { this.showing = k; this.all.dataset.show = k; S.projectBody(); } if (k === 'style') { body.hidden = false; S.syncStyle(); }
    this.sheetP = this.panel(`sheet-p s-${k}`, 'text', [h('header', {}, h('h3', {}, TITLES[k] || (k === 'style' ? 'Drawing style' : k)), h('button', { class: 'b sm', html: icon('close', { size: 18 }), 'aria-label': 'Close', 'data-tip': 'Close', onclick: () => this.shutSheet() })), h('div', { class: 'sheet-b old' }, body)], { label: TITLES[k] || k, as: 'dialog', glass: { frost: 7, magnify: 2, grow: false } }); this.stood(); if (k === 'site' && !S.site) document.getElementById('siteQ')?.focus();
  }
  keys() {
    this.shutMenu(); this.shutSheet(); this.sheetK = 'keys'; const K = [['V', 'Select'], ['W  A  C', 'Wall, arc, curve'], ['O', 'Openings'], ['T  U', 'Stair, lift'], ['P', 'Furniture'], ['L', 'Light'], ['K', 'Check'], ['1  2  3', 'Plan, a wall square on, 3D'], ['/', 'Find anything'], ['0', 'Fit the view'], ['\\', 'Only the drawing'], ['R', 'Turn what is held'], ['M  ⇧M', 'Mirror it'], ['⌘D', 'Duplicate'], ['S  E  O', 'Split, extend, offset a wall'], ['L  H', 'Lock, hide what is held'], ['G', 'Angles and axes'], ['⌘G', 'Group'], ['Shift', 'While drawing: hold the direction'], ['Alt', 'While drawing: no snapping'], ['12\'6 ↵', 'While drawing: an exact length'], ['⌥ drag', 'Leave the grid'], ['Tab', 'The next thing under the pointer'], ['F', 'A new version from here']];
    this.sheetP = this.panel('sheet-p s-keys', 'text', [h('header', {}, h('h3', {}, 'Keys'), h('button', { class: 'b sm', html: icon('close', { size: 18 }), 'aria-label': 'Close', onclick: () => this.shutSheet() })), h('div', { class: 'sheet-b' }, h('dl', { class: 'keys' }, ...K.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])))], { label: 'Keys', as: 'dialog', glass: { frost: 7, grow: false } }); this.stood();
  }
  set(k) { force[k] = !force[k]; write(`force-${k}`, force[k]); document.documentElement.classList.toggle('calm', force.calm); this.glass.refresh(); }
  // a look-up that found nothing says why, in the card it was typed in; that one stays as it was typed
  lost(t) { this.note.classList.remove('on'); const m = /did not answer|DBMS|timed? ?out|fetch|network/i.test(t) ? 'The public records for that place are not answering right now. Try again later, or try another address.' : t; if (this.sheetK === 'site') return; const q = this.asked; this.start(); const f = this.startP?.querySelector('#sSite'); if (!f) return this.say(m); f.value = q || ''; this.lostP.textContent = m; this.lostP.hidden = false; this.stood(); }
  // nothing is drawn and there is no site: the one thing to do first
  start() {
    const S = this.api, on = S.empty() && this.mode === 'plan' && this.sheetK !== 'site' && !this.solo && !S.ui.siteBusy; if (!on) { if (this.startP) { this.drop(this.startP); this.startP = null; } return; } if (this.startP) return;
    const i = h('input', { class: 'find', id: 'sSite', placeholder: '1972 N High St, Columbus, OH', 'aria-label': 'Address, parcel ID or lat, lon', autocomplete: 'off', spellcheck: 'false', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); if (e.key === 'Escape') i.blur(); } }), go = () => { if (i.value.trim()) { this.asked = i.value.trim(); S.findSite(i.value.trim()); this.say('Looking up the lot, the buildings round it and the streets'); } };
    this.startP = this.panel('start-p', 'text', [h('h3', {}, 'Start on a real site'), h('p', { class: 'quiet' }, 'Type an address, a parcel ID or a point. Stroom finds the lot, the buildings round it and the streets.'), (this.lostP = h('p', { class: 'fault-t', hidden: true, role: 'alert' })), h('label', { class: 'search' }, h('span', { html: icon('search', { size: 20 }) }), i), h('div', { class: 'acts-r' }, h('button', { class: 'go', id: 'sSiteGo', onclick: go }, 'Find it'), h('button', { class: 'tx', id: 'sMap', onclick: () => S.openMap() }, 'Browse the map'))], { label: 'Start on a real site', glass: { frost: 5 } });
  }
  // ---- nothing but the drawing ----
  alone(v) { if (v === !!this.solo) return; this.shutMenu(); this.shutFind(); this.shutTray(); this.shutShelf(); this.shutSheet(); this.solo = v; for (const p of [this.home, this.view, this.dock]) p.hidden = v; this.bead.hidden = !v; this.held(); this.glass.refresh(); if (v) this.say('Only the drawing. Press \\ for the tools'); else this.note.classList.remove('on'); }
  // ---- keys: the Studio's own first; every other key is the planner's, as it was ----
  key(e) {
    if (e.key === 'Tab') this.stage.classList.add('tabbed'); if (document.getElementById('ifcDlg') || document.querySelector('.lotmap')) return; const t = e.target, typing = t?.matches?.('input:not([type=range]):not([type=checkbox]), select, textarea'), S = this.api, k = e.key, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); }, turning = k === 'Escape' && this.tray?.knobs.find((q) => q.held); if (turning) { stop(); return turning.cancel(); }
    if (k === 'Escape' && !typing) { if (this.cmd || this.menuP || this.sheetP) { stop(); this.shutFind() || this.shutMenu() || this.shutSheet(); return; } if (S.elev || S.busy()) return; if (this.card.wide) { stop(); return this.card.grow(false); } if (S.ui.selSet.size || S.ui.roomPt) return; if (S.ui.setIn) { stop(); S.ui.setIn = null; return this.sync(); } if (this.trayP) { stop(); const n = this.trayK; if (n === 'view') return this.go('plan'); this.shutTray(); if (S.ui.tool !== 'select') S.setTool('select'); if (this.stage.classList.contains('tabbed')) this.at(n)?.focus({ preventScroll: true }); return this.sync(); } if (this.libP) { stop(); return this.shutShelf(); } if (this.solo) { stop(); return this.alone(false); } return; }
    if (typing) return; if (t?.matches?.('[role=slider], input[type=range]') && /^(Arrow|Page|Home|End)/.test(k)) return; const mod = e.metaKey || e.ctrlKey; if (mod && k.toLowerCase() === 'k') { stop(); return this.find(); } if (mod || e.altKey || S.typed()) return; const c = k.toLowerCase(), some = S.ui.selSet.size > 0;
    if ((k === 'Enter' || k === ' ') && t?.closest?.('#studio')) { const n = k === 'Enter' && this.tray?.knobs.find((q) => q.el === t); if (n) { e.preventDefault(); n.type(); } return e.stopImmediatePropagation(); }      // Enter on a knob: type its number
    const does = { '/': () => this.find(), '\\': () => this.alone(!this.solo), 0: () => S.fit(), 1: () => this.go('plan'), 2: () => this.go('elev'), 3: () => this.go('axon'), '?': () => this.keys(), p: () => this.furnish(), v: () => { S.setTool('select'); if (this.trayK && this.trayK !== 'select') this.shutTray(); this.sync(); }, w: () => this.line('wall'), a: () => this.line('arc'), c: () => this.line('curve'), t: () => this.climb('stair'), u: () => this.climb('lift'), g: () => this.use('select', true), k: () => this.use('check') };
    if (!some) Object.assign(does, { o: () => this.use('opening'), l: () => this.use('light'), m: () => this.use('turn') }); const f = does[c]; if (!f) return; stop(); f();
  }
  line(t) { if (this.mode === 'elev') this.api.elev.close(); if (this.mode === 'axon') this.api.toggle3D(); this.shutShelf(); if (this.trayK !== 'wall') this.open('wall'); this.api.setTool(t); this.sync(); }
  climb(t) { if (this.mode === 'elev') this.api.elev.close(); if (this.mode === 'axon') this.api.toggle3D(); this.shutShelf(); if (this.trayK !== 'stairs') this.open('stairs'); this.api.setTool(t); this.sync(); }
  // ---- where the panels stand ----
  standing(all = false) { return [this.home, this.view, this.dock, this.trayP, this.libP, this.cmd, this.menuP, this.sheetP, this.startP, ...(all ? [this.ctx] : [])].filter((p) => p && !p.hidden).map((p) => this.rect(p)); }
  stood() { if (!this.ctx || !this.card) return; this.stand(); this.taken = this.standing(); this.cw = this.ctx.offsetWidth; this.ch = this.ctx.offsetHeight; this.follow(); this.glass.fresh = true; this.glass.touch(); }
  // the card stands beside what is picked (seat.js): never on it, never on another panel, and where it hides the least of the drawing. It stays put
  // while the view moves, and is out of sight while the hand moves the thing
  follow() {
    const el = this.ctx; if (!el || el.hidden) return; const S = this.api, flat = this.mode === 'plan', b = flat ? S.box() : { x: innerWidth - 20, y: 76, w: 1, h: 1 }, W = innerWidth, H = innerHeight, busy = S.dragging(); if (!flat) { const x = W - this.cw - 14; el.style.visibility = ''; el.classList.remove('out'); el.style.transform = `translate(${x}px, 74px)`; this.spot = null; this.glass.fresh = true; return; } if (el.classList.contains('out') !== !!busy) { el.classList.toggle('out', !!busy); const P = this.glass.panels.get(el); if (P) P.fades = true; } if (!b || busy) return; const gone = b.x > W || b.y > H || b.x + b.w < 0 || b.y + b.h < 0; el.style.visibility = gone ? 'hidden' : ''; if (gone) return;
    const key = this.card.key, sig = `${key}|${S.stamp()}`, w = this.cw, ht = this.ch, own = S.own(b), s = this.seat, put = (q) => at(q, b, w, ht, W, H); let r = null; if (s?.sig === sig && s.w === w && s.h === ht && !this.think) { const q = put(s); if (free(q, own, this.taken)) r = q; }
    if (!r) { this.think = false; const near = { ...S.near(b, w, ht), full: this.card.wide }, same = s?.w === w && s?.h === ht, q = choose(b, w, ht, W, H, own, this.taken, near, this.side, s?.key === key ? 0.4 : 0.15); if (q) { const keep = s?.key === key && put(s), good = keep && free(keep, own, this.taken) && cost(keep, near) < q.c + (same || !near.full ? 0.12 : 0); this.seat = { ...(good ? s : q), sig, key, w, h: ht, scale: S.view.scale }; this.side = this.seat.side; r = put(this.seat); } else { this.seat = null; r = { x: W - w - 14, y: 74 }; if (touches({ ...r, w, h: ht }, b)) r.x = 14; } }
    const x = Math.round(r.x), y = Math.round(r.y); if (this.spot?.[0] !== x || this.spot?.[1] !== y) { el.style.transform = `translate(${x}px, ${y}px)`; this.spot = [x, y]; this.glass.fresh = true; }
  }
  rested() { const z = this.seat?.scale; if (z && Math.abs(Math.log(this.api.view.scale / z)) > 0.25) { this.think = true; this.follow(); this.glass.touch(); } }
}
