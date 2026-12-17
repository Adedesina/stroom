# Brief: help me identify and reproduce a drawing style in a live, code-rendered architecture viewport

## Who I am and what I'm building
I'm an architecture student building **Stroom**, a web tool for planning and testing homes. The user draws walls and places furniture, and the tool checks rules (clearances, daylight, accessibility) live. The viewport is rendered in code, not in Photoshop:
- **3D:** three.js, orthographic isometric camera, Lambert materials, one directional light with soft (VSM) shadows, custom constant-width ink lines.
- **2D plan:** HTML canvas 2D.
- **Ideas already built:** exploded axonometric on one click, a section cut with solid poché, PNG export, and one user-selectable "ink" colour that drives everything.

I can see that my references look right and my output does not, but I don't have the vocabulary to say why. I want you to be the art director who tells me exactly what makes them read the way they do, translated into rules a renderer can follow.

## The references (attached images)
They are mostly Photoshop or illustration-composited presentation drawings:
1. Pale massing axonometrics with one saturated subject colour (cobalt, crimson) on white, soft shadows.
2. A sage-green axon: all surfaces near-white, furniture and joinery in one muted sage, no black outlines, soft contact shadows.
3. A teal floor plan sheet: deep teal poché, warm paper, hatched timber floors, tiled wet rooms, furniture as fine line symbols, a title block with areas and a scale bar.
4. A blueprint-style exploded axon; a single-colour halftone print.
5. A residential axon with a numbered 01–06 process strip.
6. Sections and section-plan composites (blue-grey and lavender): black or navy poché cut, a pale interior with people, trees, a staircase and furniture in fine line, a hatched or textured sky, ground and water, and a plan drawn directly beneath the section.

## What my current output looks like
- **3D:** pale walls and floors, furniture as flat tinted boxes, thin pale ink edges, a soft ground shadow. It is cleaner than before, but it still reads as "a computer model", not "a drawing".
- **2D sheet:** teal poché, monoline furniture symbols, hatched living floors, tiled bath. It is closer, but it still feels flat and mechanical next to the references.
- I can't say what is missing. Something is off.

## My own hypotheses about why the references work (please confirm, correct or extend)
1. **Value structure, not colour.** There's a clear three-to-four tone system: paper, light tint, mid tint, one dark (the poché). Colour is just one hue ramped across those tones.
2. **The poché is the anchor.** The darkest tone appears only at the cut, so the eye reads the section first.
3. **Line weight hierarchy.** Cut lines are heavy, edges beyond are medium, and furniture and texture lines are hairline. My output uses almost one weight.
4. **Everything has texture.** Sky, water, ground, floors and walls carry hatching, stippling or scribble in the ink colour, so no surface is a flat fill.
5. **Entourage gives scale and life.** Trees, people, cars, birds, plants, books and lamps are drawn at fine-line detail. They are what make it feel inhabited.
6. **Furniture is specific.** Real objects (wardrobe door lines, a bed with pillows, a chair with legs), not boxes.
7. **Soft, directional light.** Shadows are tonal and slightly stylised, not physically exact.
8. **Restraint.** Almost no pure black or pure white, with warm paper throughout and one hue.
9. **Composition and typography.** A calm margin, small caps captions, a small title block, a scale bar.

## What I want from you
1. **Analyse** the references and give me a short, precise vocabulary for the style: what it's called, what the repeating devices are, and which of my hypotheses above are wrong.
2. **Rank the devices by impact.** If I could implement only five things, which five would move my output most from "CAD model" to "presentation drawing"?
3. **Translate into renderer rules** for each of these, concretely (numbers, ratios, formulae where you can):
   - 3D axonometric (tones for lit, shaded and shadow faces; edge line weights; whether to draw outlines at all; shadow softness and colour).
   - 2D plan (poché tone, line-weight tiers, hatch spacing and angle, tile scale, furniture symbol rules, shadow treatment).
   - Section and elevation (cut poché, the beyond-the-cut treatment, entourage, sky and ground texture).
   - The palette: a way to derive a full tonal ramp from one chosen hue, including how to keep warm-paper neutrals harmonious.
4. **Say what can be done procedurally in code** (shaders, hatching, line-weight rules, stippling, post-process passes) versus what needs hand-drawn or sourced assets (trees, people, cars, furniture), with a sensible way to build an asset library.
5. **Give me a prioritised build order**, small steps, each something I can show and judge visually.
6. **Ask me up to five questions** if something about my goals would change your advice.

Please be specific and opinionated. I would rather have a clear recommendation I can disagree with than a list of options.
