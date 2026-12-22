# Stroom: the build plan

Draft 1, 2026-12-22. The order is Claude's proposal. The owner decides it.

## What we are building

A place where several people design one real building at the same time. Each person works in their own compartment, and the
building remembers why every wall is where it is.

## How we use this file

- **One step at a time.** The next step starts when the current one meets its "Done when" list.
- **Every step ends in something you can open and use**, with pictures, a changelog entry and passing tests.
- **Anything new to look at is shown as a small mock-up first.** It is built once the owner approves it.
- **"You decide" comes before building.** Those answers are written into the step.
- New ideas go to [Parked](#parked), not into the step being built.
- Status is one of: `next`, `building`, `done`, `waiting`.

## Where Stroom stands today

| Works now | Missing |
|---|---|
| Real lots, with streets and neighbours | Setbacks and the area you may build in |
| Walls, openings, furniture, levels, lifts | Compartments smaller than a whole level |
| Undo, branches and versions of a drawing | Accounts. Work is saved in one browser only |
| Sun, with the neighbours' shadows | Two people in one project |
| Checks for geometry, and code as advice | Structural grid, and pipes lined up through levels |
| IFC export (experimental) | Quantities and cost. Wind |

The stairs drawn run by run and the round atriums went live on 2026-12-22. Solids that cut each other do not work on the live
site yet: see step G1 of the geometry plan.

**The geometry and BIM tools have a plan of their own: [GEOMETRY-PLAN.md](GEOMETRY-PLAN.md).** Claude proposes doing its steps G1
to G5 before step 3 here, because compartments are only worth sharing once people can make real buildings in them. The owner
has not decided this yet.

## The steps

| # | Step | Status |
|---|---|---|
| 1 | Put the stairs and geometry live | done, one fault open |
| 2 | One clean base | next |
| 3 | Why is this wall here? | waiting |
| 4 | Split a level into compartments | waiting |
| 5 | Pins: what neighbours agree on | waiting |
| 6 | Projects that live online | waiting |
| 7 | Work at the same time | waiting |
| 8 | Fork, compare, merge | waiting |
| 9 | What the lot allows | waiting |
| 10 | Grid and stacks through the levels | waiting |
| 11 | A day in the building | waiting |
| 12 | Live quantities, then cost | waiting |
| 13 | Briefs and questions in plain words | waiting |
| 14 | One real pilot | waiting |

Why this order: compartments are the founding idea, so they come before accounts. The online version then stores the right
shape from the start, and nothing single-user has to be undone later.

---

### 1. Put the stairs and geometry live

Join the finished stairs and geometry with the Studio that is live now.

**Done when**
- [ ] Every test suite passes on the joined version. One lot map test (M02) waits on Cook County's server, which is too slow
      today. It fails the same way on the live version.
- [x] Stairs, a round atrium, the new furniture and the day view have been looked at together, in light and dark.
- [x] The owner has seen pictures and said yes to publishing.
- [x] `/app` and `/app/` both answer on the live site.
- [ ] IFC export and solid cutting work on the live site. The site's security setting blocks them (found after publishing).

### 2. One clean base

Many branches and working copies are open, some of them in temporary folders a restart can clear. The old screen also still
exists behind `?old`, because the older tests press its buttons.

**Done when**
- [ ] Every branch is listed as merged, kept or dropped. Nothing is deleted without the owner's yes.
- [ ] Unfinished work is out of the temporary folders and backed up on GitHub.
- [ ] The older tests run on the Studio, and the old screen is gone.

**You decide:** which unfinished branches still matter.

### 3. Why is this wall here? *(Claude's pick)*

Tap a wall and it tells its story: who drew it, when it moved, what it was moved for, and what would break or get better if it
moved again. You can pin a short reason to it, such as "keeps the morning sun in the bedroom".

This is Stroom's thesis, and the pieces exist already: the history of edits and the check for where a wall could stand. It is
also what makes shared work possible, because the next person sees the reason before moving the wall.

**Done when**
- [ ] Any wall shows its moves in order, and tapping one shows the plan as it was then.
- [ ] A reason stays with its wall through copy, undo and export.
- [ ] Moving a wall that has a reason shows that reason. It never blocks the move.

**You decide:** whether the story opens as a card on the wall or as a strip along the bottom.

### 4. Split a level into compartments

Draw a line round part of a level, a flat or a core for example, and it becomes its own compartment with its own history. The
rest stays visible but faint and locked, like tracing paper. This is built for one person first.

**Done when**
- [ ] A level can be split and joined back with nothing lost.
- [ ] An edit in one compartment cannot change another. A test tries to break this.
- [ ] Undo in one compartment leaves the others alone.
- [ ] Drawings made before this open unchanged.

**You decide:** who owns a wall shared by two compartments. Claude suggests it belongs to neither and changes only when both
sides agree.

### 5. Pins: what neighbours agree on

Pins are the fixed points where compartments meet: the entry door, windows, pipe stacks, columns and cores. Inside a
compartment you are free. A pin moves only by agreement.

**Done when**
- [ ] Pins show on the plan, in 3D and on the level above.
- [ ] A design that misses a pin says so plainly.
- [ ] Two designs with the same pins can be swapped in one move.

**You decide:** which things are always pins, and which the designer chooses.

### 6. Projects that live online

Sign in, and the same project opens on any computer. Share it with a link to look at.

**Done when**
- [ ] A project saved on one computer opens on another, exactly the same.
- [ ] Losing the connection loses no work.
- [ ] Projects already saved in a browser can be moved online.
- [ ] Only people who were invited can open a private project.

**You decide:** how people sign in, the monthly budget for the service, and whether Stroom still works without an account.
Claude suggests that it does.

### 7. Work at the same time

Two people open one building. Each takes a compartment and sees the other's work appear, faint, as it happens.

**Done when**
- [ ] Two people edit two compartments for 30 minutes, and both end with the same building.
- [ ] It is always clear who has which compartment, and an abandoned one is released.
- [ ] Changing a pin asks the neighbour.

**You decide:** how long a compartment is held after someone goes quiet.

### 8. Fork, compare, merge

Take someone's design, try your own version, lay the two over each other, and bring back the parts you want. Credit follows the
work.

**Done when**
- [ ] Two versions can be seen over each other, with the differences drawn on the plan.
- [ ] A group of rooms can be brought across, and its walls join cleanly.
- [ ] Every version shows what it came from and who made it.

### 9. What the lot allows

The setbacks from the zoning code drawn on the lot, and the area left to build in. Ohio first.

**Done when**
- [ ] One real Ohio lot shows its setbacks, each with the code section it was read from.
- [ ] A value not yet checked against the code says so on screen.
- [ ] Building outside the line is a warning, never a block.

**You decide:** the first city. Claude suggests Columbus, because its zoning was already read for the restaurant project.

### 10. Grid and stacks through the levels

A structural grid you draw and snap to. Columns and pipe stacks show through every level, so you can see when something above
does not line up with what is below.

**Done when**
- [ ] Grid lines have names, and columns sit on them on every level.
- [ ] A column or bathroom that misses the one below is shown in plan and in 3D.
- [ ] Stroom says plainly that this is alignment, not a structural calculation.

### 11. A day in the building *(Claude's pick)*

Press play and watch a household live in the plan: who wakes first, where the sun is, who waits for the bathroom, whose sleep a
door disturbs. A code check says a plan is allowed. This shows whether it is good to live in.

**Done when**
- [ ] Two to four people with set routines walk real routes through the drawn plan.
- [ ] Each clash is named with its place and time, and tapping it goes there.
- [ ] Routines are shown and can be edited, and labelled as assumptions.
- [ ] Changing a wall changes the day at once.
- [ ] Sun through an opening in the roof is counted. Today only windows are, and the sun card says so.

**You decide:** the first household.

### 12. Live quantities, then cost

First count what is drawn: wall lengths by type, glass, floor area, corners, pipe stacks, usable share. Cost comes after, as a
range, once there are real Ohio prices to use.

**Done when**
- [ ] Every number can be tapped to light up what it counts.
- [ ] The totals match a hand check on one real drawing.
- [ ] No cost appears until its price has a named source and date.

**You decide:** where the prices come from: a bought price book, or a local builder's figures.

### 13. Briefs and questions in plain words

A developer writes what they need in normal sentences, and Stroom turns it into a checklist the drawing is measured against. A
designer who is unsure can ask about the plan. The AI reads and explains. It never draws the walls.

**Done when**
- [ ] A written brief becomes a list the developer corrects and approves.
- [ ] Answers point at the wall, room or rule they are about.
- [ ] When it does not know, it says so.

**You decide:** the monthly budget for the AI.

### 14. One real pilot

One real Ohio lot, one developer or architect, and about five students working in compartments. This is where we learn whether
the marketplace is worth building.

**Done when**
- [ ] The group finishes several layouts for the same lot.
- [ ] The developer says which one they would take further, and why.
- [ ] We write down what broke, what confused people and what they asked for.

**You decide:** who to ask first. Every layout is marked as a concept, not for permits or construction.

---

## Parked

Good ideas that wait until the steps above need them.

- **Marketplace:** paid tasks, entry tests, blind A or B voting, rankings and royalties. It waits for the pilot. Payments,
  contracts and data licensing need a lawyer first.
- **Wind:** no wind engine is in this repo yet, so the site should not say there is one.
- **Whole-building IFC, tested in Revit.** Move this up if the pilot's architect needs it.
- **A phone version** for viewing and small edits.
- **Settings page** for glass strength, and real glass bending in Safari and Firefox.
- **Section cut** with a live section view.

## Always true

- Real sites only. Test data is labelled as a test.
- You draw and Stroom advises. Code never blocks a move.
- Each rule names its source, and says "recalled, to verify" until it is checked.
- Nothing goes live without the owner's yes.

## Log

| Date | What changed |
|---|---|
| 2026-12-22 | First draft. Step 1 started: the merge is done on `integrate/stairs-2026-12-22`, not live. |
| 2026-12-22 | Step 1 published. Found after: the live site blocks IFC export and solid cutting. Geometry plan written. |
