// prefs.js: what the person asked their computer for (less motion, less transparency, more contrast), and the Studio's own two switches for the same.
export const calm = matchMedia('(prefers-reduced-motion: reduce)'), plain = matchMedia('(prefers-reduced-transparency: reduce)'), strong = matchMedia('(prefers-contrast: more)');
export const force = { solid: false, calm: false };
