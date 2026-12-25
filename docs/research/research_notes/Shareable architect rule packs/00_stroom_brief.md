# Brief: Stroom, and the question (read from the repository on 2026-12-23, commit 0a1a819)

## The owner's question
How can one architect encode the way they plan (their "system" or rules) in Stroom, so that another architect can apply the
same rules to a different building? Example: one architect has a proven way of making efficient 2-bed and 3-bed units; another
wants to spread those units round their own perimeter with the same rules. Small example: tag a space "bathroom", say how many
people will use it, and the bathroom rules apply. How would that attach to Stroom, and what can be tried first?

Owner's choices: go deepest on **the rule format itself** (how rules are written, versioned, shared, combined). Sharing is
**undecided: compare** open and free, paid marketplace, and inside one firm. Test case: **published housing systems** with real
numbers that can be cited.

## Three layers of "rule" (working frame; challenge it if the evidence says otherwise)
1. **Requirements**: "a bathroom for 4 people needs 2 basins and a separate toilet". Can be checked.
2. **Layouts that adapt**: a good bathroom that stretches, mirrors, or swaps to another variant as the room changes.
3. **Placement strategy**: "bathrooms back onto the core, living rooms take the corners, 2-beds sit between 3-beds".

## What Stroom is
A browser tool for planning homes and buildings in plan and 3D. Its thesis: "every wall knows why it is where it is".
Principles that any proposal must respect:
- **The human designs, the engine checks and suggests.** Suggestions are shown as ghosts and never applied without a tap.
- **Drawing is free.** Geometry that cannot exist is always checked. Code, accessibility and clearances are opt-in advice, off
  by default; they never block, skip, move or correct anything.
- **Every rule carries provenance**: its source and status ("recalled, to verify" until checked against the source text). Never
  show a green tick that a wrong value could produce.
- **AI reads and explains, it never draws the walls** (docs/PLAN.md, step 13).
- **Use an existing library if one does the job.** Ship small working versions.

## Technical facts
- Plain ES modules, **no build step, no Node, no framework**. Libraries are vendored: Three.js, Clipper2, Manifold (WASM),
  web-ifc (WASM), SunCalc. No server-side engine. Projects are saved in one browser; no accounts and no sharing yet.
- The live site's Content-Security-Policy is `script-src 'self' 'wasm-unsafe-eval'`: WASM runs, but `eval` and `new Function`
  are blocked, and `connect-src 'self'` blocks calls to other origins.
- State = shell + walls + doors + windows + furniture + stairs + room tags + groups. It is changed only by **ops** appended to a
  branch; state = replay of ops; branches can be forked. Op types include addWall, moveWall, addDoor, addFurn, setRoom, group,
  xform, batch.
- 6-inch grid. Rooms are never drawn: they are **found by flood fill**. What a person says about a room is a **tag at a point**
  (`setRoom` with name, use, open, sky). `src/spaces.js` lists about 40 uses (Bedroom, Bath, Kitchen...), some with an IBC
  occupant load; today people = area / load. A room cannot be given a number of users.
- `src/rules.js` is **one global constant list** of about 60 numbers: `{ value | hard/soft, text, source, status }`. Users cannot
  add, change or switch rules by set. `kindOf` sorts each into geometry, note or code.
- `src/catalog.js`: furniture with size and clearance zones; each zone names a rule in rules.js.
- `src/analyze.js` (916 lines): a pure function state -> rooms, checks, metrics; runs on drag. The **checks themselves are
  hand-written code**, each emitting `{ key, level: hard|soft, rule, msg, at }`.
- `src/suggest.js`: "feasible band" (where a wall can slide: red, amber, green), "why is this wall here", and "ghost forks": tries
  small moves of one wall or piece, scores each with analyze(), offers the best 3. It cannot place a set of pieces or a unit.
- `tests/bench/tower_apartments.js`: a labelled test tower with 2-bed and 3-bed homes on a wavy perimeter round one core. Half a
  home is drawn once in code and mirrored: in effect one architect's system, hard-coded.
- `src/fit.js`, `src/rows.js`: rows of openings along a wall that keep their rule (count or spacing) when the wall changes.
- Plan ahead (docs/PLAN.md): compartments (part of a level with its own history), pins (entry door, stacks, columns, cores agreed
  between neighbours), online projects, fork/compare/merge. A marketplace is parked until a pilot.

## Privacy
Do not put the owner's name, email or the project's name in requests to outside services beyond ordinary web searches about the
topic. Search for the topic, not for the project.
