// icons.js: the four things Floating Studio has to say that Stroom's icon set did not have yet, drawn by the same rule (lab/icons/icons.js).
import { ICONS } from '../icons/icons.js';
Object.assign(ICONS, {
  alone: { t: 'Only the drawing', c: 'M3.5 4.5h17v15h-17z', d: 'M8 16h8', f: 1 },
  solid: { t: 'Solid panels', c: 'M6 8.5h12v7H6z', s: 'M2.5 5.5H21.5M2.5 12H6M18 12h3.5M2.5 18.5h19', f: 1 },
  still: { t: 'No motion', c: 'M8 6h2.6v12H8zM13.4 6H16v12h-2.6z', f: 1 },
  planned: { t: 'Not built yet', d: 'M4.5 19.5v-9L12 4.5l7.5 6v9z', f: 'M4.5 19.5v-9L12 4.5l7.5 6v9z' },
});
