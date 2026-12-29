// plansheet.js: the plan as a PDF. How large one foot is on the paper, and which paper; beside them the page as it will be. What does not fit cannot be chosen.
import { h } from './dom.js';
import { icon } from './icons.js';

// kept: { paper, scale } as they were chosen while it is open, so that an edit to the drawing does not take them away
export function planSheet(S, close, kept = {}) {
  const P = S.planPdf, all = P.choices(), k0 = all.scales.findIndex(([k]) => k === kept.k); let { paper, scale } = all; if (k0 >= 0 && all.fits[kept.paper]?.[k0]) { paper = kept.paper; scale = k0; }
  const cv = h('canvas', { class: 'pp-page', role: 'img', 'aria-label': 'The page as it will be' }), say = h('p', { id: 'ppSay' }), radio = (id, L, on, f) => h('div', { class: 'to-s', role: 'radiogroup', 'aria-label': id }, ...L.map(([t, off], i) => h('button', { class: 'tx', role: 'radio', 'aria-checked': `${i === on}`, disabled: off, 'data-pp': `${id[0].toLowerCase()}${i}`, onclick: () => f(i) }, t)));
  const keep = () => Object.assign(kept, { paper, k: all.scales[scale][0] }), rows = h('div', {}), fits = all.fits, show = () => {
    const biggest = (i) => fits[i].indexOf(true);
    rows.replaceChildren(h('h4', {}, '1 ft is'), radio('Scale', all.scales.map(([, w]) => [`${w} in`, false]), scale, (j) => { scale = j; if (!fits[paper][j]) paper = fits.findIndex((f) => f[j]); keep(); show(); }),
      h('h4', {}, 'Paper, in inches'), radio('Paper', all.sheets.map(([a, b], i) => [`${a} × ${b}`, biggest(i) < 0]), paper, (i) => { paper = i; if (!fits[i][scale]) scale = biggest(i); keep(); show(); }));
    say.textContent = `${S.level.name}, ${all.scales[scale][1]} in to the foot, on ${all.sheets[paper].join(' × ')} in.${all.sized ? ' With the outside sizes, wall face to wall face.' : ''}`; const pic = P.look(paper, scale); cv.width = 640; cv.height = Math.round(640 * pic.height / pic.width); const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, cv.width, cv.height);
  };
  show(); return [h('header', {}, h('h3', {}, 'Plan as a PDF'), h('button', { class: 'b sm', html: icon('close', { size: 18 }), 'aria-label': 'Close', onclick: close })),
    h('div', { class: 'sheet-b' }, h('div', { class: 'pl-b' }, cv, rows, say, h('p', { class: 'quiet' }, 'Print it at 100%, not fitted to the paper, and a ruler on it is right.'), h('button', { class: 'go', id: 'ppSave', onclick: () => P.save(paper, scale) }, h('span', { class: 'ar', html: icon('save', { size: 19 }) }), 'Save the PDF')))];
}
