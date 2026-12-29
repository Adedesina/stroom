// linksheet.js: open this drawing on another device: a code to scan with the phone's camera, and the same as a link to copy or send (link.js).
import { h } from './dom.js';
import { icon } from './icons.js';
import { generate } from '../../vendor/lean-qr/index.mjs';
import { linkTo, TOLD } from '../link.js';

export function linkSheet(S, say) {
  const box = h('div', { class: 'lnk', 'aria-live': 'polite' }), touch = matchMedia('(pointer: coarse)').matches;
  const make = async () => {
    box.replaceChildren(h('p', { class: 'quiet', id: 'lkWait' }, 'Making the link')); let url;
    try { url = await linkTo(JSON.stringify({ project: S.project })); } catch (e) { box.replaceChildren(h('p', { id: 'lkNo' }, TOLD[e.why] || TOLD.offline), h('div', { class: 'lnk-b' }, h('button', { class: 'b', onclick: make }, 'Try again'), h('button', { class: 'b', onclick: () => S.exportProject() }, 'Save to a file'))); return; }
    const cv = h('canvas', { class: 'lnk-q', role: 'img', 'aria-label': 'A code to scan with a phone' }); generate(url).toCanvas(cv, { on: [0, 0, 0], off: [255, 255, 255], pad: 4 });
    const field = h('input', { class: 'lnk-u', id: 'lkUrl', readonly: true, value: url, 'aria-label': 'The link', onfocus: (e) => e.target.select() });
    const copy = h('button', { class: 'b', id: 'lkCopy', onclick: async () => { try { await navigator.clipboard.writeText(url); say('Copied the link'); } catch (e) { field.focus(); field.select(); say('Press copy on your keyboard'); } } }, 'Copy the link');
    const send = navigator.share && touch ? h('button', { class: 'b', id: 'lkSend', onclick: () => navigator.share({ url, title: S.project.name || 'A Stroom drawing' }).catch(() => {}) }, h('span', { class: 'ar', html: icon('export', { size: 18 }) }), 'Send') : null;
    box.replaceChildren(...(touch ? [] : [h('p', {}, 'Point your phone’s camera at this and tap the link that shows.'), cv]), ...(touch ? [h('p', {}, 'Send this link to your other device and open it there.')] : []), field, h('div', { class: 'lnk-b' }, copy, send),
      h('p', { class: 'quiet' }, 'It opens a copy of the drawing as it is now. What you change there stays there, until you make a link back.'), h('p', { class: 'quiet' }, 'Anyone who has the link can open it. It is locked before it leaves this browser, so the site that keeps it cannot read it.'));
  };
  make(); return box;
}
