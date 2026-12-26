# Plants

Every plant with a name can be found in Stroom, seen beside a person, turned in 3D and put in a drawing. This page says where the names and the numbers come from, and how to add to them.

## Where it comes from

- **Names, families, how each lives, its climate and where it grows wild:** Govaerts R (ed.). 2026. *WCVP: World Checklist of Vascular Plants*. Facilitated by the Royal Botanic Gardens, Kew. <https://doi.org/10.34885/nswv-8994>. Version 16 of 4 June 2026, licence CC BY, taken from the `rWCVPdata` repository on GitHub. 365,810 accepted species in 14,138 genera and 456 families, and 597,717 names they had before. Stroom shows this credit in the plant list.
- **Form, leaf, flower, season and size:** rows of our own (`tools/plants/rows`), written from general knowledge by a team of agents and checked by machine for form and for impossible sizes. **Recalled, to verify.** They are typical sizes, not a promise: the sheet of each plant says so.
- **More everyday names:** the checklist of the USDA PLANTS database (public domain, `plants.sc.egov.usda.gov/DocumentLibrary/Txt/plantlst.txt`) and the English names in Wikidata (CC0). `tools/plant_names.py` cleans them and writes `tools/plants/names.txt`: a name is kept only when it says which plant is meant. The question asked of Wikidata: `SELECT ?n ?c WHERE { ?t wdt:P5037 ?k ; wdt:P225 ?n ; wdt:P1843 ?c . FILTER(LANG(?c)="en") }`.
- **Measured heights:** "Height, Mature" of the USDA PLANTS database (public domain), in `tools/plants/heights.txt`. A tree's *Full grown* goes up to that height when it is higher than ours, never down. A plant of which the height agrees, or was taken from there, is marked `usda`, and its sheet says so. Where the two are far apart and it is no tree, ours stays: the database has slips (a trumpet vine of 2 ft).
- **Names that are not settled:** Kew has names of which nobody has worked out yet which plant they mean, and garden hybrids it keeps apart. They are found too, and the sheet says so.
- **Not used:** Trefle's database. Its licence (ODbL) asks that everything built on it is shared the same way.

95,465 plants have a row of their own: 43,066 species, 50,767 garden varieties, and 1,632 forms, groups and garden hybrids. 5,040 genera and every family have one too. So of all species 303,882 are grown from their genus and 18,862 from their family. 14,515 wild plants without a row have an everyday name all the same, and 36,499 names that Kew has not settled are findable. 14,515 wild plants without a row have an everyday name all the same, and 36,499 names that Kew has not settled are findable. 16,268 wild plants without a row have an everyday name all the same, and 36,499 names that Kew has not settled are findable. 16,268 wild plants without a row have an everyday name all the same, and 36,499 names that Kew has not settled are findable. Of the species with a row, 27,497 could be held against what Kew says of how they live; ten differed, and in those the row was right (a climbing paper mulberry, a rowan that lies on the ground).

Every list was written by one reader and read again by another, who mended 4,619 rows, looked up heights and added 25,209 plants that were missed. Held against the USDA's heights, 82 of 100 lie between our usual and our full height, a quarter more or less; the rest are mostly climbers, which that list gives as 1 or 2 ft. Heights apart from the ones above, and all widths, are **recalled, to verify**: estimates from the plant's nearest relatives. The app says so on every sheet: typical sizes, to check with a nursery.

True mosses are not on Kew's list, which has only plants with veins. The ones used in gardens and on roofs are in `s-mosses.txt`.

A plant without a row of its own is grown from its genus, or from its family, together with what Kew says of how it lives. The sheet says which: "It is grown from what is usual for Acer".

## A row

    botanical name | everyday names | form | leaf | leaf in | keeps | green | fall | flower | colour | bloom | height | width | full height | pace | bark | uses

Seventeen fields, `|` between them. Lengths of a plant are in feet, of a leaf in inches. `keeps`: D bare in winter, E evergreen, S in between. `bloom`: months in the north, `4-5`. Forms, leaves and flowers are the names in `src/plantgrow.js` and `src/plantleaf.js`. A garden variety has its name in single quotes: `Acer palmatum 'Bloodgood'`.

## Adding one

Add its row to a file in `tools/plants/rows`, then:

    python3 tools/build_plants.py KEW tools/plants/rows

`KEW` is a folder with the checklist as two tables, `species.pkl` and `names.pkl`. The tool counts what it wrote and names every row it had to leave out.

## In the app

| File | What it does |
|---|---|
| `src/plants/` | the list itself, in small files: only those a search needs are loaded |
| `src/plantbook.js` | finds a plant by any name, and says at which sizes it exists |
| `src/plantfacts.js` | reads the facts, and what they mean in a month of the year |
| `src/plantgrow.js`, `plantleaf.js` | grow it: limbs, leaves, flowers |
| `src/plantpic.js` | draws it, beside a person 5 ft 8 in tall, on the same ground and in the same feet |
| `src/plants.js`, `plantplan.js` | a plant in a drawing: its piece, and its sign in the plan |
| `src/studio/flora.js`, `plant3d.js` | the shelf (`garden.js` makes it the low bar while planting), the sheet of one plant, and View in 3D |

The search also takes what a plant is for or like: `hedge`, `lawn`, `roof`, `shade tree`, `evergreen climber`, `white flowers`. A row that names a use first in its last field is shown before one that names it later.

A drawing keeps the facts of its own plants in one line each, so it opens the same without the list, and also when the list has changed.
