# Ideas for later

Not scheduled. Each line: the idea, why, where it would live.

## Settings page (planned)
- **Glass strength control.** Let the user pick the glass look (frosted / 22 / 34 / 40) and judge it on their own screen.
  Glass is tuned by the `--glass-strength`, `--glass-bezel`, `--glass-blur`, `--glass-sat` and `--glass-light` variables
  (defaults in `src/glass.js` and `site/site.css`; now 34 / 22). A settings page would just set these on `:root` and remember the choice.
  Noted 2026-12-17.
