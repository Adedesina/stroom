// Turns the planner's floating panels into glass. Its own file because the site's CSP (script-src 'self') blocks inline scripts.
import { glass } from './glass.js';
const old = new URLSearchParams(location.search).has('old');      // the Studio has glass of its own
// The furniture library and the inspector hold text over the drawing, so they are frosted (styles.css, .frost) and not a lens.
if (old) document.querySelectorAll('.float:not(.frost)').forEach((e) => { e.classList.add('glass'); glass(e); });
