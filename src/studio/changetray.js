// changetray.js: what was changed, shown on the plan and in 3D, told line by line, and sent as one picture of before and after (changes.js).
import { h } from './dom.js';
import { icon } from './icons.js';
import { Tray } from './trays.js';
import { INK } from '../changes.js';
import { give } from '../paper.js';

export class ChangeTray extends Tray {
  constructor(s) {
    super(s, 'What changed'); const S = this.S; S.ui.changed = { was: false, from: 'open' }; if (S.ui.selSet.size) S.select([]); this.row.classList.add('chg');
    this.when = this.words('Which plan', [['was', 'Before', () => this.show(true), 'The plan as it was'], ['now', 'After', () => this.show(false), 'The plan as it is, with what changed marked']]);
    this.give = h('button', { class: 'go', id: 'sSend', 'data-tip': 'One picture of before and after, with every change in words', onclick: () => this.send() }, h('span', { class: 'ar', html: icon('picture', { size: 19 }) }), 'Send');
    this.anew = h('button', { class: 'ln', id: 'sCount', 'data-tip': 'What you change from now on is shown, and nothing before it', onclick: () => { S.ui.changed.from = 'open'; S.changes.count(); this.key = null; this.sync(); s.say('Counted from here'); } }, 'Count from here');
    this.from = this.words('Counted', [['open', 'Since it was opened', (k) => this.since(k), 'Since the drawing was opened, or since you pressed Count from here'], ['day', 'Since yesterday', (k) => this.since(k), 'Against the drawing as it stood when today began']]); this.who = h('span', { class: 'quiet', id: 'sAgainst', hidden: true });
    this.list = h('ol', { class: 'chg-l', 'aria-label': 'What changed' }); this.row.append(h('div', { class: 'chg-h' }, this.when, this.anew, this.give), h('div', { class: 'chg-f' }, this.from, this.who), this.list); this.ready = null;
  }
  close() { super.close(); clearTimeout(this.soon); this.pin?.remove(); this.pin = null; this.S.ui.changed = null; this.S.paint(); if (this.S.ui.in3d) this.S.renderAll(); }
  since(k) { this.S.ui.changed.from = k; this.key = null; this.sync(); this.S.paint(); if (this.S.ui.in3d) this.S.renderAll(); }
  show(was) { if (was && this.S.ui.in3d) this.s.go('plan'); this.S.ui.changed.was = was; this.when.pick(was ? 'was' : 'now'); this.S.paint(); }
  sync() {
    const S = this.S; if (!S.ui.changed || S.dragging()) return; this.pins(); const all = S.changes.L, here = S.changes.here, key = JSON.stringify([all.map((l) => [l.id, l.L.map((c) => c.say), l.rooms]), S.level.id, S.ui.changed.from, S.changes.against, S.changes.unknown]); this.when.pick(S.ui.changed.was ? 'was' : 'now'); if (this.key === key) return; this.key = key; this.ready = null; clearTimeout(this.soon);
    const B = S.changes.against, day = !B && S.ui.changed.from === 'day', no = S.changes.unknown, [b0, b1] = this.when.querySelectorAll('.tx'); b0.textContent = B ? B.name : 'Before'; b1.textContent = B ? B.own : 'After'; this.from.hidden = !!B; this.from.pick(day ? 'day' : 'open'); this.who.hidden = !B; this.who.textContent = B ? `This version, ${B.own}, against ${B.name}. This level only` : ''; this.anew.hidden = !!B;
    const n = all.reduce((q, l) => q + l.L.length, 0), other = all.filter((l) => l !== here); for (const b of [this.give, this.anew]) b.disabled = !all.length;
    this.list.replaceChildren(...(here ? [...here.L.map((c) => h('li', {}, h('button', { class: 'chg-r', onclick: () => this.goTo(c) }, h('i', { style: `background:${INK[c.how]}` }, `${c.n}`), h('span', {}, c.say)))), ...here.rooms.map((t) => h('li', { class: 'quiet' }, t))] : []), ...other.map((l) => h('li', {}, h('button', { class: 'chg-r', onclick: () => S.switchLevel(l.id) }, h('i', { class: 'lv' }, `${l.L.length}`), h('span', {}, `${l.name}: ${l.L.length === 1 ? '1 change' : `${l.L.length} changes`}`)))));
    const many = n === 1 ? '1 change' : `${n} changes`, ink = 'Green is new, red is gone, blue moved', lost = no.length ? `${many === '0 changes' ? 'What' : `${no.join(', ')}: what`} changed since yesterday is not known: some steps do not say when they were made` : '';
    this.tell(day && lost ? `${n ? `${many} since yesterday. ` : ''}${lost}` : B ? (all.length ? `${many} from ${B.name} to this version. ${ink}` : `Nothing on the plan is different from ${B.name}`) : day ? (all.length ? `${many} since yesterday. ${ink}` : 'Nothing is changed since yesterday') : all.length ? `${many} since the drawing was opened. ${ink}` : 'Nothing is changed yet. Move, draw or delete something, and it shows here', false);
    if (all.length) this.soon = setTimeout(() => { if (this.key === key) this.made(); }, 900);      // made ahead: a phone only shares what is ready when it is tapped
  }
  // the same numbers in 3D, over the things themselves
  pins() {
    const S = this.S, v = S.ui.in3d && S.v3d, L = v?.toClient ? S.changes.here?.L || [] : []; if (!L.length) { this.pin?.remove(); this.pin = null; return; }
    if (!this.pin) { this.pin = h('div', { class: 'pins', 'aria-hidden': 'true' }); this.s.stage.prepend(this.pin); } while (this.pin.children.length > L.length) this.pin.lastChild.remove(); while (this.pin.children.length < L.length) this.pin.append(h('i', {}));
    L.forEach((c, i) => { const st = S.state, o = st[c.k]?.[c.id], z = !c.to ? 6 : c.k === 'walls' ? o.height || st.clearH || 96 : c.k === 'wins' ? ((o.sill ?? 30) + (o.head ?? 84)) / 2 : c.k === 'doors' ? (o.head || 80) / 2 : c.k === 'furn' ? 30 : 0, [x, y] = v.toClient([c.at[0] * 6, c.at[1] * 6, z]), el = this.pin.children[i]; el.textContent = c.n; el.style.background = INK[c.how]; el.style.transform = `translate(${Math.round(x - 11)}px, ${Math.round(y - 11)}px)`; });
  }
  goTo(c) { const S = this.S; if (S.ui.changed.was && c.how !== 'gone') this.show(false); if (c.how === 'gone' && !S.ui.changed.was) this.show(true); S.see(c.at); }
  made() { const key = this.key; if (this.ready?.key === key) return this.ready.file; const cv = this.S.changes.picture(), file = new Promise((ok) => cv.toBlob((b) => ok(b && new File([b], this.S.changes.file(), { type: 'image/png' })), 'image/png')); this.ready = { key, file }; return file; }
  async send() {
    const s = this.s, S = this.S, file = await this.made(); if (!file) return s.say('The picture could not be made'); const text = S.changes.words();
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); } catch (e) { if (e.name === 'NotAllowedError') s.say('Ready now. Tap Send once more'); else if (e.name !== 'AbortError') { give(file, file.name); s.say('Saved the picture'); } } return; }
    give(file, file.name); try { await navigator.clipboard.writeText(text); s.say('Saved the picture. The words are copied as well'); } catch { s.say('Saved the picture'); }
  }
}
