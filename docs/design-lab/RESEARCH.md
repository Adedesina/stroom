# Research

Official documentation was read unless noted. **Blender's manual and Vectorworks' help refused the request (HTTP 403), so nothing is claimed about
either.** "Friction" and "how Stroom does it" are my judgement, not the sources'.

## Glass
Apple describes Liquid Glass as a layer for controls and navigation, not for content, to be used sparingly, with a regular variant for text and a
clear one for rich media that needs a 35 % dimming layer over bright content ([HIG, Materials](https://developer.apple.com/design/human-interface-guidelines/materials)).
Its identity is lensing at the edge; it adapts to what is behind it, and larger pieces look thicker ([WWDC25, 219](https://developer.apple.com/videos/play/wwdc2025/219/)).
Custom backgrounds in controls and glass on glass are to be avoided, and every icon needs a label
([Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass)).
*Taken over:* glass only on controls, larger panels thicker, no glass on glass, adaptive ink. *Not taken over:* Apple's shapes, icons or numbers.
Bending through `backdrop-filter: url()` is still open in [WebKit](https://bugs.webkit.org/show_bug.cgi?id=245510) and [Firefox](https://bugzilla.mozilla.org/show_bug.cgi?id=1808785).

## The workflows

| Workflow | 1. How it is done | 2. Friction | 3. Worth keeping | 4. In the lab | 5. Measured by |
|---|---|---|---|---|---|
| Choose a tool | Figma groups tools under one button with an arrow for the rest ([source](https://help.figma.com/hc/en-us/articles/360041064174)) | The rest are out of sight and need a small target | One button for a family | The button is the last tool used; the mark opens the family; it can be pinned; letters and digits reach all | Distance to each tool, then time per tool (Experiments page) |
| Edit a selected thing | Archicad's pet palette appears at the part clicked, and changes with it ([source](https://help.graphisoft.com/AC/26/INT/_AC26_Help/020_Configuration/020_Configuration-25.htm)) | It is another row of icons at the cursor | Actions come to the thing | Properties stand beside the selection, never on it, and stay still while they are clear of it | Panel over selection: must be 0 |
| Give an exact size | Revit shows temporary dimensions on selection ([source](https://help.autodesk.com/cloudhelp/2023/ENU/Revit-DocumentPresent/files/GUID-74FFB00B-FB29-44B7-8FEA-613DBE010AD4.htm)). SketchUp takes a typed size during or after the action ([source](https://help.sketchup.com/en/using-measurements-box)). Rhino's gumball takes one on a handle ([source](https://docs.mcneel.com/rhino/8/help/en-us/commands/gumball.htm)) | A box in a corner is far from the thing | Typing on the geometry itself | Each size on the drawing is a button: click, type, Enter | Steps to an exact size: 3 |
| Repeat an opening | Revit's linear array asks for a number, and a distance to the second or the last ([source](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-Model/files/GUID-683B5686-405B-4B0F-BEBB-465EA61C61D3.htm)) | Nothing is seen until it is made | The rule stays with the row | Every number that fits is a small elevation. Pointing at one shows it on the wall; leaving takes it away | Choices compared without a click; original unchanged |
| Shape an opening | See `docs/plan/opening-editor.md` on `feat/opening-editor`, with its sources | Leaving the building to make a shape | Rise, spring line, sill as terms | Handles on crown, spring line, jambs and sill | Error against the built arch: under 0.1 mm |
| Place furniture | Not researched in those programs | - | - | The picture is the symbol that will be placed. Click or drag, R turns | Same lines in both: tested |
