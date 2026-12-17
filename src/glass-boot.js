// Turns the planner's floating panels into glass. Its own file because the site's CSP (script-src 'self') blocks inline scripts.
import { glass } from './glass.js';
document.querySelectorAll('.float').forEach((e) => { e.classList.add('glass'); glass(e); });
