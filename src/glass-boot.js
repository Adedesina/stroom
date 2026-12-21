// Turns the planner's floating panels into glass. Its own file because the site's CSP (script-src 'self') blocks inline scripts.
import { glass } from './glass.js';
// The furniture library and the inspector hold text over the drawing, so they are frosted (styles.css, .frost) and not a lens.
document.querySelectorAll('.float:not(.frost)').forEach((e) => { e.classList.add('glass'); glass(e); });
