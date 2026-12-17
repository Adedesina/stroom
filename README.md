# roomgraph

A constraint-aware, version-controlled 2.5D residential space planner: think The Sims crossed with Figma and Git.

**Thesis:** every wall knows why it is where it is.

## Run

```bash
python3 tools/serve.py
```

Then open http://127.0.0.1:8795. Tests are at `/tests.html`.

## What v0.1 does

- **Walls on a 6-inch grid.**
  - Swipe across a room to split it.
  - Drag a wall to slide it; walls that end on it stretch.
  - Drag it off the plan to delete it.
- **Doors.** Double-click a wall to add a door. Tap a door to cycle its swing and hinge.
- **Rooms found live.** Every closed loop becomes a room with its area printed in the middle.
- **Furniture names the room.**
  - A bed makes a Bedroom.
  - A toilet with a shower or tub makes a Bath; a toilet alone makes a Half bath.
  - A counter makes a Kitchen, and a sofa makes Living.
  - The header updates (2BR / 1BA).
- **Clearance zones.** Every piece carries hard and comfortable zones from `src/rules.js`: green, amber or red.
- **Walking body.** A 24-inch person walks from the entry to every bed side, toilet and counter. Spots only an 18-inch sideways squeeze can reach show red in the Walk lens.
- **Lenses:**
  - Clearances
  - Walk, with the route to the bath
  - Daylight depth heatmap
  - Sightlines from the door and the sofa to the toilet
  - Wheelchair: 36-inch route and 60-inch turning circle
- **Feasible band.** Select a wall to see every position it could take, coloured green, amber or red. "Why is it here?" lists what breaks or gets fixed one step either way.
- **Ghost forks.** The engine tries a few hundred small moves and offers the 3 best. Apply one, or fork with it.
- **Spatial Git.**
  - Every edit is an op.
  - Scrub the timeline or press Play to watch the plan build itself.
  - Editing the past forks a branch automatically.
  - The branch tree shows metrics, and Compare writes the difference as sentences.
- **HUD:**
  - gross area
  - efficiency
  - hall area
  - new plumbing risers (against the shared stack)
  - problems and warnings
- **3D cutaway.** Full height, or cut at 4 ft.
- **Export and import** of the design graph (JSON). Work is saved in the browser automatically.

Every rule value is marked "recalled, to verify" until it is checked against the code text.
