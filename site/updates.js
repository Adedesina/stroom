import { dotWord } from './dots.js';
for (const el of document.querySelectorAll('[data-dots]')) dotWord(el, el.dataset.dots);
