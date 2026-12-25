# Stroom: build rules (read first, every session)

A constraint-aware, version-controlled 2.5D residential space-planning engine.
Thesis: **every wall knows why it is where it is.** Walls form rooms, furniture names rooms and
tests them, and every move is an event you can scrub, fork and compare.

## HARD RULE (owner, 22 December 2026). Never compromised
**Use only what the editor can do. If the editor cannot do it, build that ability into the editor first, then use it.**
- Benchmarks, examples and demos are made in Stroom by real pointer and keyboard, from real elements. No scripts placing parts, no pictures rendered outside the app shown as progress.
- A wall is a wall, a window a window, a column a column. Never a block or an extrusion standing in for one.
- Not possible yet? Leave the gap, name it, and build the ability.

## The three questions at the front of every exchange (owner, 2026-12-15)
1. **How can we make it better?** End every piece of work with one concrete improvement idea.
2. **Does something already do this?** If an existing repo or library achieves the goal, use it.
   Write the decision in `docs/reuse.md` (used, considered, rejected and why).
3. **How fast can we ship it?** Ship a working version first, then improve it in small releases.
   A working, imperfect feature beats a perfect plan. Log every release in `CHANGELOG.md`.

## How the engine is built
- **The design graph (JSON) is the truth.** Its state = shell + walls + doors + furniture.
  Every edit is an op appended to a branch. State = replay of ops. Never mutate state outside an op.
- **Orthogonal, on a 6-inch grid.** Walls sit on grid lines; rooms are found by flood fill over
  6-inch cells. Fast and robust. Non-orthogonal walls come later, through a polygon library.
- **Rules carry provenance.** Every number lives in `src/rules.js` with its source and status.
  A recalled value says "recalled, to verify" until it is checked against the code text.
- **Geometry vs code (owner, 2026-12-19).** Drawing is free. Geometry that contradicts itself or cannot exist is always
  checked (red, or amber when it is only a warning) and counted on its own. Building code, accessibility and clearances are
  opt-in advice, off by default, with their own count: they never block, skip, move or correct anything, and no building
  type is ever required. `kindOf` in `src/rules.js` says which is which. Never show a green tick that a wrong value could
  produce.
- **The human designs, the engine checks and suggests.** Suggestions (ghost forks) are offered,
  never applied without a tap.
- **Test shells are labelled.** Anything not a real site says so on screen.

## Run
- No build step, no Node needed: plain ES modules, vendored Three.js in `vendor/`.
- Serve: `python3 tools/serve.py` (no-cache dev server on 8795) (preview config "stroom").
- Tests: open `/tests.html`; every line must say PASS.

## Publish
- Stroom is its own website (not under astudios.dev). Source: `site/` (front page, `updates.html` template, `site.css`, favicon) plus the planner files.
- `python3 tools/build_site.py` builds `dist/`: `/` front page, `/updates/` (generated from CHANGELOG.md, so every release note there goes live), `/app/` planner.
- Vercel runs that build on every push to `main` (vercel.json). Keep CHANGELOG.md current: it is the public updates page.
