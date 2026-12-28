// Every number the engine judges with lives here, with its source and status.
// hard = code minimum or physical limit (red). soft = planning guidance (amber).
// Status stays "recalled, to verify" until checked against the source text.

const RECALLED = 'recalled, to verify';
const r = (o) => ({ status: RECALLED, ...o });
// Texts read for these numbers. Ohio's house code is its own text, not the model code word for word: where the two differ, ohio holds Ohio's number.
//   RCO  Residential Code of Ohio, section 3 (Ohio Administrative Code 4101:8-3-01, in effect since 1 July 2019), read 23 Dec 2026 at codes.ohio.gov/ohio-administrative-code/rule-4101:8-3-01
//   ADA  2010 ADA Standards, read 23 Dec 2026 at access-board.gov/ada
// The model code itself (IRC, IBC) could not be opened: its site turns programs away. A number that only the model code gives stays recalled.
const RCO = (k) => `Residential Code of Ohio ${k}, read 23 Dec 2026`, ADA = (k) => `2010 ADA Standards ${k}, read 23 Dec 2026`;
const read = (o) => ({ status: 'verified', ...o });

export const RULES = {
  bedSide:      r({ hard: 24, soft: 30, text: 'Walkway beside the bed', source: 'Residential planning guidance (Neufert, common practice)' }),
  bedHead:      { value: 24, height: 30, text: 'A piece up to 30 in high may stand beside the bed within 24 in of its head', source: 'Design judgement: a nightstand belongs there', status: 'design rule' },
  bedFoot:      r({ hard: 0,  soft: 24, text: 'Walkway at the foot of the bed', source: 'Residential planning guidance' }),
  wcFront:      read({ hard: 21, soft: 30, text: 'Clear space in front of the toilet', source: `${RCO('Figure 307.1')} (21 in); 30 in is planning guidance`, status: '21 in verified, 30 in to verify' }),
  wcSide:       read({ hard: 5,  soft: 5,  text: 'Toilet 15 in from centre to a side obstruction', source: RCO('Figure 307.1') }),
  lavFront:     read({ hard: 21, soft: 30, text: 'Clear space in front of the basin', source: `${RCO('Figure 307.1')} (21 in); 30 in is planning guidance`, status: '21 in verified, 30 in to verify' }),
  showerFront:  read({ hard: 24, soft: 30, text: 'Clear space at the shower entry', source: `${RCO('Figure 307.1')} (24 in); 30 in is planning guidance`, status: '24 in verified, 30 in to verify' }),
  tubFront:     r({ hard: 21, soft: 30, text: 'Clear space beside the tub', source: 'Planning guidance, not a code number: Ohio’s Figure 307.1 gives 21 in only between a toilet and a tub facing it' }),
  counterFront: r({ hard: 36, soft: 42, text: 'Work aisle in front of the counter', source: 'NKBA kitchen planning guidelines' }),
  fridgeFront:  r({ hard: 36, soft: 36, text: 'Room for the fridge door to swing', source: 'Typical 36 in fridge door' }),
  tableChairs:  r({ hard: 30, soft: 36, text: 'Chair pull-out behind the table', source: 'Residential planning guidance' }),
  sofaFront:    r({ hard: 18, soft: 30, text: 'Knee space and walkway in front of the sofa', source: 'Residential planning guidance' }),
  storageFront: r({ hard: 30, soft: 36, text: 'Standing space to open the wardrobe', source: 'Residential planning guidance' }),
  deskFront:    r({ hard: 30, soft: 36, text: 'Chair space at the desk', source: 'Residential planning guidance' }),

  roomArea:     read({ value: 70, text: 'Habitable room at least 70 sf (not a kitchen)', source: RCO('304.1') }),
  roomDim:      read({ value: 7, text: 'Habitable room fits 7 ft in every direction (not a kitchen)', source: RCO('304.2') }),
  bedroomWindow:read({ text: 'Sleeping room needs an exterior window (escape and light)', source: RCO('310.1 and 303.1') }),
  livingWindow: read({ text: 'Living space should have an exterior window (lamps and house ventilation can stand in for it)', source: RCO('303.1') }),
  daylightDepth:r({ value: 20, text: 'Living spaces within about 20 ft of glass (2.5 x head height)', source: 'Daylighting rule of thumb' }),
  roomDoor:     { text: 'Every room needs a way in', source: 'Physical', status: 'physical' },
  wayTall:      { value: 72, text: 'An opening with no glass that stands on the floor and is at least 6 ft high is a way through between two rooms', source: 'Stroom limit, physical, not a code value', status: 'physical' },
  lotLine:      { text: 'The building stays on its own lot', source: 'Lot line from the county parcel map (GIS, not a survey)', status: 'property line' },
  setback:      { text: 'The building stays behind the setbacks set for this lot', source: 'Typed for this drawing. Not looked up in any zoning code, deed or plat', status: 'typed, to verify' },
  nearHeight:   { storey: 3.5, roof: 5, storeys: 3, garage: 8, hut: 40, small: 250, above: 1.6, text: 'A neighbour’s mapped height is not believed when it is more than 3.5 m a storey and 5 m for the roof (a house with no storeys on record counts as 3; a garage 8 m at most)', source: 'Stroom’s own limits, for drawing the surroundings', status: 'design rule' },
  doorSwing:    { text: 'Door swing must stay clear', source: 'Physical', status: 'physical' },
  openClash:    { value: 0, text: 'Two openings do not share the same piece of wall, and an opening does not run across a wall that meets its own', source: 'Physical', status: 'physical' },
  doorSolid:    { value: 3, least: 12, text: 'No solid or column stands in a door (up to 3 in beside a jamb is let pass; under 12 in left is no way through)', source: 'Physical; the 3 in and the 12 in are Stroom\'s own', status: 'physical' },
  wallGap:      { text: 'Walls that close a room meet: through a gap, however small, the room has no floor of its own', source: 'Physical', status: 'physical' },
  doorWall:     { value: 3, text: 'No wall stands in a door (up to 3 in beside a jamb is let pass)', source: 'Physical; the 3 in is Stroom\'s own', status: 'physical' },
  overlap:      { text: 'Furniture cannot overlap walls or other furniture', source: 'Physical', status: 'physical' },

  body:         r({ value: 24, text: 'Adult walking width', source: 'Anthropometric planning guidance' }),
  squeeze:      r({ value: 18, text: 'Sideways squeeze width', source: 'Anthropometric planning guidance' }),
  wheelchair:   read({ value: 36, text: 'Wheelchair route 36 in clear', source: ADA('403.5.1') }),
  turning:      read({ value: 60, text: 'Wheelchair turning circle 60 in', source: ADA('304.3.1') }),
  stackReach:   r({ value: 6, text: 'Wet fixtures within about 6 ft of a stack can share it', source: 'Plumbing layout rule of thumb' }),
  // A bathroom's people (bath.js, 2026-12-25). by: which of its two numbers a rule reads, share (over a day) or once (at the same time). of: what it counts.
  // table: [from, to, at least]. each: one for each so many people, and a part of that counts as a full one (our reading; the rule does not say).
  bathBasins:   { by: 'once', of: 'basins', table: [[1, 1, 1], [2, 2, 2]], text: 'A basin each for the people who use a bathroom at the same time (one or two)', source: 'Stroom\'s own starting rule. No published source found', status: 'design rule' },
  bathToilets:  { by: 'share', of: 'toilets', each: 6, text: 'A toilet for each 6 people who share a bathroom', source: 'Ohio Administrative Code 5122-30-14 (O), licensed shared homes. Only a guide anywhere else', status: 'read at the source, Dec 2026; not yet confirmed by an architect' },
  bathLavs:     { by: 'share', of: 'basins', each: 6, text: 'A basin for each 6 people who share a bathroom', source: 'Ohio Administrative Code 5122-30-14 (O), licensed shared homes. Only a guide anywhere else', status: 'read at the source, Dec 2026; not yet confirmed by an architect' },
  bathWash:     { by: 'share', of: 'wash', each: 8, text: 'A shower or bath for each 8 people who share a bathroom', source: 'Ohio Administrative Code 5122-30-14 (O), licensed shared homes. Only a guide anywhere else', status: 'read at the source, Dec 2026; not yet confirmed by an architect' },
  bathMinutes:  { toilets: 3, basins: 2, wash: 10, busy: 120, text: 'Minutes each person needs at the toilet, the basin, and the shower or bath, and how many minutes the busy time lasts, until the person types their own', source: 'An example to start from, not measured', status: 'assumed' },
  privacy:      { text: 'Toilet not in view from the front door or the sofa', source: 'Design judgement', status: 'design rule' },
  bathPath:     { text: 'Route to the bath should not cut through the seating', source: 'Design judgement', status: 'design rule' },

  // Occupant layer: soft, depends on who lives there. Never code.
  windowSill:   { value: 30, text: 'Window sill height', source: 'Assumed typical residential window', status: 'assumed' },
  windowHead:   { value: 84, text: 'Window head height', source: 'Assumed typical residential window', status: 'assumed' },
  eyeInBed:     { value: 42, text: 'Eye height sitting up in bed', source: 'Assumed: 24 in mattress top + seated eye height', status: 'assumed' },
  glareCone:    { value: 45, text: 'Sun counts as in your eyes within 45° of where you face', source: 'Design judgement', status: 'design rule' },
  wakeGlare:    { value: 20, text: 'Direct sun in your eyes for 20 min or more around waking', source: 'Design judgement (occupant comfort), from the owner\'s own east-facing bedroom', status: 'occupant rule' },
  morningSun:   { text: 'Someone who wants morning light gets direct sun in the room around waking', source: 'Design judgement (occupant preference)', status: 'occupant rule' },

  // Levels (2026-12-17)
  floorToFloor: r({ value: 120, text: 'Floor-to-floor height of a new level (10 ft)', source: 'Stroom default, agreed with the owner 2026-12-17; typical residential 9 to 10 ft' }),
  slabDepth:    r({ value: 12, text: 'Floor structure depth between levels (12 in)', source: 'Typical wood-joist or thin concrete floor depth' }),
  overhang:     { text: 'A wall past the level below stands on a cantilevered slab: it needs structure to carry it', source: 'Structural judgement', status: 'design rule' },
  dormerFront:  { value: 42, short: 18, least: 12, width: 24, text: 'A new dormer has a front 42 in high over the slope, less where the ridge is near; its front is never lower than 12 in, and it is never narrower than 24 in', source: 'Stroom default, chosen here: room for a small window. Not from a book', status: 'design judgement' },
  lowSlope:     { value: 2, text: 'A parapet stands on a roof that falls no more than 2 in 12', source: 'The usual line between a low slope and a steep one: recalled, not looked up', status: 'recalled, to verify' },
  parapetWall:  { value: 6, text: 'A new parapet is 6 in thick until another thickness is typed', source: 'Stroom default, chosen here. Not from a book', status: 'design judgement' },
  roofFall:     { value: 0.25, text: 'A flat roof falls at least 1/4 in 12 to where its water runs off', source: 'IBC 1507 and IRC R905, minimum slope of membrane roofs: recalled, not looked up', status: 'recalled, to verify' },
  roofUnder:    { text: 'A roof covers only what no floor covers', source: 'Stroom design rule', status: 'design rule' },
  tallWall:     { text: 'A wall goes no higher than its storey', source: 'Stroom design rule', status: 'design rule' },
  roofCut:      { text: 'A window is wholly under the roof over its wall', source: 'Stroom design rule', status: 'design rule' },
  standIn:      { text: 'A wall, window, door, column or chimney is a real part, not a plain shape that looks like one', source: 'Stroom hard rule, 22 December 2026', status: 'design rule' },
  stairUp:      { text: 'An upper level is reached by a stair', source: 'Physical', status: 'physical' },
  stairRest:    { text: 'A stair starts on a floor and arrives on a floor', source: 'Physical', status: 'physical' },
  doorTall:     { value: 80, text: 'A door with no height of its own is taken as 6 ft 8 in tall, for what its leaf can hit', source: 'Common door size (6 ft 8 in)', status: 'physical' },
  stairSize:    { value: 12, width: [12, 240], tread: [4, 36], riser: [4, 12], text: 'A typed stair width of 12 to 240 in, tread of 4 to 36 in and riser limit of 4 to 12 in; outside these no stair can be built (code limits stay advice)', source: 'Stroom limit, physical, not a code value', status: 'physical' },
  doorLow:      { value: 36, text: 'Under 3 ft of height a doorway is no way through, not even into a store', source: 'Stroom design note', status: 'design rule' },
  doorGraze:    { value: 2, text: 'A door leaf that reaches less than 2 in into a stair or stairwell only grazes its edge and is not flagged', source: 'Stroom tolerance (drawing precision, not code)', status: 'physical' },
  stairSeat:    { value: 6, text: 'A stair drawn within 6 in of a wall that runs along it stands against that wall', source: 'Stroom tolerance: one step of the grid', status: 'design rule' },
  underStair:   { value: 0, text: 'Nothing stands higher than the underside of the stair over it, and no door is higher than the stair lets it be', source: 'Physical', status: 'physical' },
  stairClash:   { text: 'Two stairs, or a stair and a lift, cannot stand in the same place', source: 'Physical', status: 'physical' },
  // Stairs (2026-12-17). value is the model code's number (IRC 2021), ohio the one in Ohio's own house code, where it is another
  stairRiser:   r({ value: 7.75, ohio: 8.25, text: 'Riser height at most 7¾ in (a house in Ohio: 8¼ in)', source: `IRC 2021 R311.7.5.1, recalled; ${RCO('311.7.5.1')}`, status: 'Ohio verified, the other to verify' }),
  stairRiserAll: { value: 7, text: 'Risers at most 7 in, except in houses and inside flats (7¾ in there)', source: '2024 Ohio Building Code 1011.5.2 and exception 3 (IBC 2021), read 21 Dec 2026 at codes.iccsafe.org/content/OHBC2024P2/chapter-10-means-of-egress', status: 'verified' },
  stairTread:   r({ value: 10, ohio: 9, text: 'Tread depth at least 10 in (a house in Ohio: 9 in)', source: `IRC 2021 R311.7.5.2, recalled; ${RCO('311.7.5.2')}`, status: 'Ohio verified, the other to verify' }),
  stairWidth:   read({ value: 36, text: 'Stair at least 36 in wide', source: RCO('311.7.1') }),
  stairHead:    read({ value: 80, text: 'Headroom at least 6 ft 8 in over the stair', source: RCO('311.7.2') }),
  stairFlight:  r({ value: 151, ohio: 148.5, text: 'A flight rises at most 12 ft 7 in between floors or landings (a house in Ohio: 12 ft 4½ in)', source: `IRC 2021 R311.7.3, recalled; ${RCO('311.7.3')}`, status: 'Ohio verified, the other to verify' }),
  stairLanding: read({ value: 36, text: 'A landing at the top and bottom of each stair, as wide as the stair and at least 36 in deep (an indoor stair may do without the one at the top if no door swings over it)', source: RCO('311.7.6') }),
  guard:        r({ value: 42, ohio: 36, text: 'Guard at least 42 in high at an open edge (a house in Ohio: 36 in)', source: `IBC 1015.3, recalled; ${RCO('312.1.2')}`, status: 'Ohio verified, the other to verify' }),
  openEdge:     { text: 'Nothing stands on, and no door opens onto, a floor that is not there', source: 'Physical', status: 'physical' },
  // Lifts (2026-12-18)
  liftCar:      read({ value: 80, depth: 54, cars: [[80, 51, 42], [54, 80, 36], [60, 60, 36]], text: 'Lift car 80 in wide and 51 deep with a 42 in door, or 54 wide and 80 deep or 60 × 60 with a 36 in door', source: ADA('Table 407.4.1') }),
  liftDoor:     read({ value: 42, least: 36, text: 'Lift door at least 36 in clear, and 42 in a car wider than it is deep with its door in the middle', source: ADA('Table 407.4.1') }),
  liftStretcher: r({ value: 84, width: 24, text: 'In a building of four or more storeys one car holds a 24 × 84 in stretcher lying flat', source: 'IBC 3002.4' }),
  liftLanding:  { value: 60, text: 'Clear floor in front of a lift door, 60 in deep', source: 'Design default: a 60 in wheelchair turning circle', status: 'design rule' },
  // Garage doors (2026-12-24): the room each kind needs. value = over the opening. Read 24 Dec 2026
  garageSectional: { value: 12, side: 4.5, back: 16, radius: 12, text: 'Sectional garage door on a 12 in track: 12 in over the opening, 4½ in each side, and its own height plus 16 in behind it', source: 'Clopay, garage door track options: standard radius track', status: 'read on the maker\'s page' },
  garageRollup:  { value: 19, side: 6, steps: [[96, 19], [120, 20], [168, 20.5]], text: 'Roll-up garage door: 19 in over an opening up to 8 ft high, 20 in up to 10 ft, 20½ in up to 14 ft, and 6 in each side', source: 'Janus International, 1950HD rolling sheet door installation instructions (pushed up by hand)', status: 'read in the maker\'s sheet' },
  garageSwing:   { value: 5.5, side: 2, out: 0.5, text: 'Swing-up garage door: 5½ in over the opening (140 mm; the maker has fittings for less), 2 in each side (50 mm), and clear ground in front, as its foot swings out', source: 'B&D Tilt-A-Dor fittings guide. It gives no figure for the swing: half the door\'s height is worked out here for a leaf hung at its middle', status: 'headroom and sideroom read in the maker\'s guide; the swing is to verify with the maker' },
  garageSize:    { value: 108, height: 84, text: 'A garage door for one car starts at 9 ft wide and 7 ft high', source: 'usual US sizes, recalled', status: 'recalled, to verify' },
  garageSlide:   { value: 2, side: 8, stand: 3.15, lath: 3.15, leaf: 0.83, bend: 12, lap: 2, text: 'Side-sliding garage door: 2 in over the opening (50 mm), 8 in beside it on the side it goes to (200 mm), and 3⅛ in along the inside of the wall it runs on (80 mm). Upright laths 3⅛ in wide and ⅞ in thick (80 by 21 mm). It follows a curved wall and goes round corners', source: 'Room and laths: Garage Door Centre (UK), pages on Rundum Meir round-the-corner doors. 80 mm along the wall: a Rundum Meir project in Barbour Product Search. Both seen as search summaries on 26 Dec 2026, their pages not opened. The 12 in bend at a corner and the 2 in it laps each jamb are Stroom drawing sizes', status: 'to verify with the maker; it is made to order, and no smallest curve was found' },
  garageBow:     { value: 1, text: 'A garage door that lifts is straight: Stroom puts none where the wall curves more than 1 in across it. A side-sliding door follows the curve', source: 'Stroom, for the tolerance', status: 'Stroom tolerance, not from a maker' },
  garageMove:    { value: 0.5, steps: 50, piece: 6, seconds: 2.5, cut: 48, text: 'A garage door shown on its way: a sectional door runs up its track and back under the ceiling, a roll-up winds up, a side-sliding one follows its track. The top of a swing-up runs back while its foot swings out, furthest half way', source: 'Worked out by Stroom from the track and the room each kind needs. What it touches is looked for at 50 places along the way, in pieces of 6 in', status: 'the way of a swing-up is to verify with the maker' },
  // a pattern of holes in a wall (rows.js, up)
  blockWall:     { value: 12, rib: 4, least: 2, text: 'A wall of open blocks starts as 12 in blocks with 4 in between the holes. Holes can be from 2 in up', source: 'A usual size of decorative screen block, 12 by 12 in, recalled; the 4 in is a drawing size', status: 'recalled, to verify' },
  // on the face of a wall: a niche (niche.js) and a shelf
  wallNiche:     { value: 3.5, back: 0.25, text: 'A niche starts 3½ in deep and leaves at least ¼ in of back', source: 'The depth of a 2×4 stud, the space there is between two studs, recalled; the back is a drawing size, so that a niche never goes through', status: 'recalled, to verify' },
  wallShelf:     { value: 10, thick: 1.5, text: 'A shelf on a wall starts 1½ in thick and 10 in deep', source: 'A usual size of a floating shelf, recalled. What holds it up is not worked out', status: 'drawing size, not from a maker' },
  garageDrawn:   { value: 2, leaf: 2, section: 21, curtain: 1, lap: 1.2, track: 3.5, text: 'Parts of a garage door drawn at a usual size: a 2 in leaf in sections of at most 21 in, a 1 in curtain, 2 in tracks', source: 'Stroom drawing sizes; the 30 mm a swing-up leaf laps its opening each side is from the B&D guide. Not for ordering', status: 'drawing size, not from a maker' },
  garageRoom:    { value: 0, text: 'A garage door needs free room over it, beside it and behind it to open', source: 'the maker\'s figures for its kind, above', status: 'worked out from the drawing' },
  // Escalators (2026-12-24). lower, upper: from each end to the bend; depth: the truss; pit, pitDepth: what it needs in the floor at its lower end
  escalator:     { value: 30, angles: [30, 27.3], flat: 2, lower: 87, upper: 98, radius: 41.3, depth: 41.3, pit: 169.3, pitDepth: 45.3, head: 84, most: 590.5, widths: { 24: { truss: 44.5, pit: 46.9 }, 32: { truss: 52.4, pit: 54.7 }, 40: { truss: 60.2, pit: 62.6 } }, text: 'Escalator at 30° or 27.3° with two flat steps at each end: 7 ft 3 in to the lower bend, 8 ft 2 in to the upper one, a truss 3 ft 5 in deep, a pit 14 ft 1 in long and 3 ft 9 in deep, 7 ft clear over its steps, for a climb up to 49 ft 2½ in', source: 'TK Elevator, escalator and moving walk planning guide, page 10 (velino), read 24 Dec 2026', status: 'read in the maker\'s guide' },
  escalatorDrawn: { value: 16, step: 16, hand: 39, newel: 16, turn: 15, rail: 4, glass: 0.4, deck: 3, gap: 0.5, plate: 1, text: 'Parts of an escalator drawn at a usual size: steps 16 in apart, a handrail 39 in over them, a 3 in deck beside them', source: 'handrail and newel measured off the drawing in the TK Elevator guide, its ⅜ in glass read there; the step pitch is recalled. Not for ordering', status: 'drawing size, to verify with the maker' },
  escalatorRise: { value: 590.5, text: 'This kind of escalator climbs up to 49 ft 2½ in (15 m)', source: 'TK Elevator, escalator and moving walk planning guide, page 10 (velino), read 24 Dec 2026', status: 'read in the maker\'s guide' },
  liftRoom:     { value: 0, text: 'A lift needs its pit under its lowest floor, its height over its top floor, its machine room inside the building, and two levels to serve', source: 'the drawing, and the maker\'s sizes for its kind', status: 'worked out from the drawing' },
  escalatorWay: { value: 0, text: 'An escalator carries people one way: a level needs another way back', source: 'how an escalator works', status: 'worked out from the drawing' },
  escalatorHead: { value: 84, text: 'At least 7 ft (2134 mm) clear over the steps of an escalator', source: 'TK Elevator, escalator and moving walk planning guide, read 24 Dec 2026', status: 'read in the maker\'s guide' },
  escalatorRoom: { value: 0, text: 'An escalator needs the floor it stands on, the floor it arrives at, and nothing in its way', source: 'the drawing itself', status: 'worked out from the drawing' },
  // How a lift is driven (2026-12-24): the room each kind needs round its car. All from published planning sheets, read 24 Dec 2026.
  //   wide, deep   the shaft's clear inside over the car's clear inside     pit   below the lowest floor
  //   over         from the top floor it serves to the shaft's ceiling, or to the machine room's floor
  liftMrl:      { value: 60, wide: 22, deep: 18, pit: 60, over: 162, text: 'Machine-room-less lift: shaft 22 in wider and 18 in deeper than the car, pit 5 ft, 13 ft 6 in from the top floor to the shaft ceiling (12 ft 8 in clear under an 8 in safety beam with 2 in above it)', source: 'TK Elevator, evolution 200 brochure (US, 2023), page 23: 2500 to 4000 lb, front opening, 200 ft a minute; other makers differ', status: 'read in the maker\'s sheet' },
  liftTraction: { value: 66, wide: 28, deep: 34.5, pit: 66, over: 198, room: 180, roomH: 90, text: 'Traction lift with its machine above: shaft 28 in wider and 34½ in deeper than the car, pit 5 ft 6 in, machine room floor 16 ft 6 in above the top floor, machine room about 225 sf and 7 ft 6 in clear', source: 'US Dept of Veterans Affairs details SD142100-05 and SD142100-07 (Dec 2008): 200 ft a minute, 3500 and 4000 lb; preliminary planning only', status: 'read in the source' },
  liftHydraulic: { value: 48, wide: 20, deep: 18, pit: 48, over: 162, travel: 342, text: 'Hydraulic lift on two jacks: shaft 20 in wider and 18 in deeper than the car, pit 4 ft, 13 ft 6 in from the top floor to the shaft ceiling (12 ft 8 in clear under a safety beam, taken as 8 in with 2 in above it)', source: 'TK Elevator, endura brochure (US), page 24: 2500 to 4000 lb, front opening, two-stage above-ground jacks', status: 'read in the maker\'s sheet' },
  liftHydraulicRoom: { value: 108, h: 96, wall: 8, text: 'Machine room beside a hydraulic lift: 9 ft clear, 8 ft high, past an 8 in wall', source: 'US Dept of Veterans Affairs detail SD142400-01 (Dec 2008); drawn as deep as the shaft', status: 'read in the source' },
  liftTravel:   { value: 342, text: 'A hydraulic lift on two-stage above-ground jacks rises at most 28 ft 6 in; three stages reach 48 ft 3½ in in a shaft 4 in wider', source: 'TK Elevator, endura brochure (US), page 24', status: 'read in the maker\'s sheet' },
  liftCarHeight: { value: 88, text: 'Inside of a lift car 7 ft 4 in high', source: 'TK Elevator, evolution 200 and endura brochures, clear height F', status: 'read in the maker\'s sheet' },
  liftDrawn:    { value: 2, shell: 2, front: 14.5, railW: 2.5, railD: 3.5, weight: 8, weightH: 96, jack: 6, wall: 8, slab: 12, text: 'Parts of a lift drawn at a usual size: 2 in car walls, 14½ in from the shaft\'s front to the inside of the car, 2½ × 3½ in guide rails, an 8 in thick counterweight, 6 in jacks, 8 in shaft walls', source: 'Stroom drawing sizes; the 14½ in is worked out from SD142100-07. Not for ordering', status: 'assumed' },
  stairWinderNarrow: read({ value: 6, text: 'A tread that turns (a winder, or a curved stair) at least 6 in deep at its narrow end', source: RCO('311.7.5.2.1') }),
  stairWinderWalk: r({ value: 10, ohio: 9, text: 'A tread that turns at least 10 in deep measured 12 in in from its narrow end (a house in Ohio: 9 in)', source: `IRC 2021 R311.7.5.2.1, recalled; ${RCO('311.7.5.2.1')}`, status: 'Ohio verified, the other to verify' }),
  stairRailH:   read({ value: 34, max: 38, text: 'Handrail 34 to 38 in above the nosings', source: RCO('311.7.8.1') }),
  stairSpiral:  r({ value: 6.75, all: 7.5, riser: 9.5, width: 26, pole: 12.5, text: 'A spiral stair (round a pole of up to 12½ in radius) at least 26 in wide, its treads at least 7½ in deep 12 in in from the narrow end (6¾ in in houses and inside flats), its risers at most 9½ in', source: 'IBC 2021 1011.10 and, for houses and flats, IRC 2021 R311.7.10.1 (walking line at most 24½ in from the middle)' }),
  stairRail:    r({ value: 4, text: 'A handrail along at least one side of a flight of four or more risers', source: 'IRC 2021 R311.7.8' }),
  stairEven:    r({ value: 0.375, text: 'Treads within one flight no more than ⅜ in apart in depth', source: 'IRC 2021 R311.7.5.2' }),
  stairPace:    { value: 22, max: 27.5, text: 'Two risers and a tread together 22 to 27½ in, the length of a natural step', source: 'Rule of thumb for comfortable stairs (2 risers + 1 tread); not in the IRC', status: 'design rule' },
  guardGap:     read({ value: 4, text: 'A guard on an open side has no opening a 4 in sphere passes through (4⅜ in beside a stair)', source: RCO('312.1.3') }),
  // Pitched roofs (2026-12-23)
  roofOpening:  { text: 'A window or a door ends below the underside of the roof over its wall', source: 'Physical', status: 'physical' },
  // closets and cabinets drawn as one run (casework.js): how they are made. None of these is a code
  caseToe:      { value: 4, depth: 3, text: 'Toe space under a cabinet that stands on the floor: 4 in high, 3 in deep', source: 'Typical cabinet sizes', status: 'recalled, to verify' },
  caseTop:      { value: 1.5, over: 1, text: 'A worktop 1½ in thick, 1 in past the doors', source: 'Typical cabinet sizes', status: 'recalled, to verify' },
  caseCorner:   { value: 3, text: 'A closed strip 3 in wide each side of an inside corner, so that the doors and drawers beside it clear each other', source: 'Typical filler strip', status: 'recalled, to verify' },
  caseDoor:     { value: 24, slide: 48, drawer: 36, text: 'A door up to 24 in wide, a sliding door up to 48, a drawer up to 36', source: 'Typical cabinet sizes', status: 'recalled, to verify' },
  caseSpan:     { value: 36, text: 'A closet shelf or rail is held up at least every 36 in', source: 'Typical closet fitting', status: 'recalled, to verify' },
  caseRail:     { value: 66, two: [40, 80], text: 'A hanging rail 66 in above the floor, or two at 40 and 80 in', source: 'Typical closet fitting', status: 'recalled, to verify' },
  rowHouse:     r({ status: 'read, in a draft', value: { columns: [[40, 6], [35, 5], [25, 4], [18, 3], [16, 2]], window: { w: 38, h: 83 }, ratio: [1.75, 2.36], share: [0.3, 0.5], lintel: { h: 8, past: 8 }, sill: { h: 5, past: 2, out: 2 }, cornice: { h: 0.08, out: 0.03, bracket: 8, range: [0.05, 0.12], outs: [0.02, 0.05] }, underTop: 15, pitch: 3, pitches: [2, 6] }, text: 'The rhythm of a Cincinnati row house: how many windows across, their size and share of the front, lintel, sill, cornice and roof pitch', source: 'Over-the-Rhine Foundation, Historic Conservation Guidelines for New Construction, draft v22 of 20 January 2018 (urbancincy.com), pages 27, 35 to 37 and 42. A draft: the city adopted a later text in 2023, which has not been read. Where it gives a range, the figure inside it is Stroom\'s choice. A starting drawing only, nothing is judged by it' }),
  infill:       r({ value: { blade: 1, deep: 6, every: { louver: 8, fins: 12 } }, text: 'Louvers in a curtain wall start 8 in apart and fins 12 in, 6 in deep and 1 in thick', source: 'Stroom drawing sizes, to change. How much shade they give is not worked out', status: 'drawing size' }),
  hood:         r({ value: { out: 36, past: 12, up: 14, gable: 8, lean: 4 }, text: 'A roof over a door starts 3 ft out from the wall and 1 ft wider than the door each side', source: 'Stroom drawing sizes, to change. Nothing is judged by them', status: 'drawing size' }),
  chimneyTop:   r({ value: { roof: 36, near: 24, within: 120 }, text: 'A chimney ends at least 3 ft over the roof where it comes through, and 2 ft over anything within 10 ft of it', source: 'IRC R1003.9, recalled, to verify. Used for the height a chimney starts with; nothing is judged by it' }),
  houseKinds:   r({ value: null, text: 'The other house styles: storeys, roof shape, porch and where windows go', source: 'What marks each style: Duluth Preservation Alliance, Architectural Guide, and This Old House, American house styles (read December 2026; neither gives sizes). Every size and pitch is recalled, to verify. A starting drawing only' }),
  bay:          r({ value: { least: 36, pier: { w: 36, out: 6 }, belt: { h: 14, out: 8 }, panel: 1, rail: { h: 36, out: 12 }, cap: { h: 22, out: 9, past: 8 } }, text: 'The parts of a bay of a front, in inches: pier, band, panel, balcony, pediment', source: 'Drawing sizes, recalled, to verify. Nothing is judged by them and every one can be typed. How high a railing has to be is another matter: that is the building code, and the advice says it when it is on' }),
  street:       r({ value: { lane: 120, curb: 6, slab: 4, curbDeep: 18, asphalt: 4, base: 8, corner: 180, bend: 720, line: 4, dash: [120, 360], cross: 96, bar: 24, past: 720 }, text: 'A street is drawn with lanes 10 ft wide, a 6 in curb and a 4 in sidewalk until they are typed', source: 'Lane: NACTO Urban Street Design Guide, lane width (10 ft). Curb height: Seattle, Streets Illustrated (6 in). Sidewalk: Knightdale NC, Standard Specifications, section 4 (4 in). Corner radius, asphalt, dashes, crosswalk and all else: recalled, to verify with your city' }),
  molding:      r({ value: { w: 10, out: 4 }, text: 'A molding round an opening is drawn 10 in wide and 4 in out until it is typed', source: 'Drawing sizes, recalled, to verify. Nothing is judged by them' }),
  joinery:      r({ value: { frame: 1.5, sash: 2, depth: 4.5, thick: 1.375, bar: 0.875, sill: { out: 1.5, h: 2, past: 2 }, lintel: { h: 6, past: 4 }, trim: { w: 2.25 }, header: { h: 8, past: 0.5, cap: 0.75, out: 1.75 }, board: 0.75, proud: 0.5 }, text: 'The parts a window or a door is drawn with, in inches: frame, sash, bars, sill, lintel, trim', source: 'How far the lintel rests, how far the sill stands out and how wide the trim is: see lintelRest, sillOut and casing, each with its source. The others (frame, sash, bars, how high a lintel and a sill are) are drawing sizes, recalled, to verify. Nothing is judged by them; lintel, sill and trim can be typed. A lintel that carries is sized with the structure' }),
  pocketRoom:   r({ value: 1, text: 'A door that slides into its wall takes an opening twice its width and 1 in more, so its own width and 1 in of wall beside it', source: 'Fine Homebuilding, Problem-Free Pocket Doors, quoting the maker; Lowe\'s and other kits say nearly the same (one says 13/16 in)' }),
  sideGlass:    r({ value: 12, most: 14, text: 'Glass beside a door is usually 12 to 14 in wide', source: 'Marvin, What is a Sidelite?' }),
  sillOut:      r({ value: 1, slope: 15, text: 'A brick, stone or concrete sill stands at least 1 in out of the wall and slopes at least 15 degrees', source: 'Brick Industry Association, Technical Note 36, 1981, reissued 1988' }),
  lintelRest:   r({ value: 4, text: 'A steel lintel under brick rests at least 4 in on the wall at each end', source: 'IRC R703.8.3, as given by Knox County, Tennessee' }),
  baseboard:    r({ value: { h: 5.25, out: 0.625, color: '#f4f3ee', shoe: null }, text: 'A baseboard is often 3 to 5¼ in high and about ⅝ in thick, with a small strip (a shoe) where it meets the floor', source: 'recalled, to verify; the strip after a house in Houston, from photos' }),
  casing:       r({ value: 2.25, wide: 3.5, text: 'The boards round a door or window are usually 2¼ in wide, 3½ in in the Craftsman way, and ½ to ¾ in thick', source: 'Hunker, standard trim sizes; Engineer Fix, Craftsman window trim' }),
  doorLeaf:     r({ value: 1.75, lining: 0.75, handle: 36, text: 'A door drawn in 3D: a leaf 1¾ in thick in a frame ¾ in thick, its handle 36 in up', source: 'Typical door sizes, for the drawing only: nothing is judged by them' }),
  // Garden (2026-12-24): advice on what is planted, a kind of its own, off until asked for (gardenadvice.js)
  treeHouse:    r({ table: [[25, 10], [40, 15], [Infinity, 20]], text: 'A tree stands as far from a house as half its grown width, and no nearer than 10 ft if it grows under 25 ft high, 15 ft up to 40, 20 ft above that', source: 'Mississippi State University Extension P4026; half the width: Oklahoma State University Extension, 2022-05-22' }),
  treePit:      r({ value: 5, text: 'A tree in paving has an opening of at least 5 by 5 ft', source: 'Seattle, Streets Illustrated, street trees' }),
  treeSoil:     r({ value: 1, good: 2, deep: 36, text: 'A tree closed in by paving wants 1 to 2 cu ft of soil for every square foot of its grown crown. Soil is counted 3 ft deep', source: 'Minnesota Stormwater Manual (1 to 3); 2: Bassuk, through DeepRoot, a seller. The 3 ft is Stroom\'s own' }),
  mulchRing:    r({ value: 6, text: 'A tree in a lawn stands in a ring of mulch about 6 ft across, kept off its trunk', source: 'University of Florida IFAS, for a trunk 2 in thick' }),
  siding:       r({ value: 6, text: 'Soil lies at least 6 in below wood siding', source: 'IRC R317.1, as quoted by the town of Middleton, Idaho' }),
  overSill:     { text: 'What stands before a window grows no higher than its sill', source: 'Geometry: its grown height against the sill', status: 'design rule' },
  // Columns and beams (2026-12-23, docs/geometry/STRUCTURE.md). The strength of what they are made of is in src/sections.js, each value with its source
  loadFloor:    r({ value: 40, text: 'People and furniture on a floor: 40 lb on each square foot', source: 'IRC 2021 Table R301.5' }),
  loadSleep:    r({ value: 30, text: 'The same in a bedroom: 30 lb', source: 'IRC 2021 Table R301.5' }),
  loadDeck:     r({ value: 60, text: 'A balcony or deck: 60 lb', source: 'ASCE 7-16 Table 4.3-1: one and a half times the floor it serves' }),
  loadRoof:     r({ value: 20, text: 'People working on a roof: 20 lb. Snow is not in it', source: 'IRC 2021 Table R301.6' }),
  loadDead:     r({ value: 10, text: 'The floor or roof itself: 10 lb on each square foot', source: 'IRC 2021 joist tables R502.3.1; a concrete floor weighs far more' }),
  sagLive:      r({ value: 360, text: 'Under people and furniture a beam sags at most a 360th of its length', source: 'IRC 2021 Table R301.7' }),
  sagAll:       r({ value: 240, text: 'Under all of its load a beam sags at most a 240th of its length', source: 'IBC 2021 Table 1604.3' }),
  beamHead:     r({ value: 80, text: 'At least 6 ft 8 in clear under a beam where one walks', source: 'IBC 2021 1003.3; houses IRC R305.1' }),
  lintelSeat:   r({ value: 1.5, text: 'A lintel rests at least 1½ in on the wall at each side', source: 'IRC 2021 R502.6' }),
  wallSet:      r({ value: 12, text: 'A wall that carries may stand beside the wall or beam under it by as much as the floor is deep: 12 in', source: 'IRC R502.4: no more than the depth of the joists', status: 'recalled, to verify' }),
  wetBolt:      r({ value: 0.7, text: 'A bolt in wood that stays wet holds 0.7 of what it holds in dry wood', source: 'NDS 2018 Table 11.3.3', status: 'recalled, to verify' }),
  bentBeam:     r({ value: 0.67, text: 'A curved beam twists. Two thirds of the shear strength of wood counts against twist; a rectangular steel tube as AISC has it, with bending and shear once the twist is over a fifth of its limit', source: 'Wood Handbook FPL-GTR-282, ch. 5 and Eq. 9-9, 9-24; AISC 360-16 H3.1 and H3.2, read 25 Dec 2026', status: 'verified' }),
  bentLayer:    r({ value: 125, text: 'Glued wood is bent to a radius of at least 125 times the thickness of its layers, taken as ¾ in', source: 'Wood Handbook FPL-GTR-282, ch. 11: 100 to 125 times, read 25 Dec 2026', status: 'verified' }),
  bentLess:     r({ value: 2000, text: 'Bent glued wood holds less in bending: 1 - 2000 (layer / radius)²', source: 'NDS 2018 5.3.8', status: 'recalled, to verify' }),
  shakes:       r({ value: 8, text: 'A floor that shakes fewer than 8 times a second lets people feel others walk', source: 'ASCE 7-02 CB.1.3: a sag of 5 mm under its load, which is 8 times a second by its formula; read 24 Dec 2026', status: 'verified' }),
  wallLb:       r({ value: 11, thick: 12, text: 'What a wall of wood studs weighs: 11 lb on each square foot of its face, 12 when it is thicker than 6½ in. Openings are not taken off. For brick, block and concrete see MADE in loads.js', source: 'ASCE 7-02 Table C3-1: exterior stud walls, 2×4 and 2×6; read 24 Dec 2026', status: 'verified' }),
  wallGlass:    r({ value: 8, text: 'What a glass wall or a low wall weighs: 8 lb on each square foot', source: 'ASCE 7-02 Table C3-1: windows, glass, frame and sash; studs with gypsum board at each side; read 24 Dec 2026', status: 'verified' }),
  snowFlat:     r({ value: 0.7, text: 'Snow on a roof is 0.7 of the snow on the ground, and at least the ground snow up to 20 lb', source: 'ASCE 7-02 7.3, for an ordinary heated building in ordinary country; 7.6 for snow on one side, 7.7 for drifts, 7.10 for rain on it. What slides off a steep roof onto a lower one is not counted; read 24 Dec 2026', status: 'verified' }),
  windWay:      r({ value: 0.85, text: 'The strongest wind does not come from the worst side: 0.85 of it is counted', source: 'ASCE 7-02 Table 6-4; read 24 Dec 2026', status: 'verified' }),
  braceShear:   r({ value: 240, wind: 335, text: 'A wall with 7/16 in wood panels nailed every 6 in holds 240 lb a foot against an earthquake, 335 against wind', source: 'SDPWS 2015 Table 4.3A, sheathing grade, 8d nails at 6 in, half of the tabled 480 and 670; read 24 Dec 2026', status: 'verified' }),
  sideways:     { text: 'Enough length of wall to hold the building against wind and earthquake. An engineer has to check it', source: 'ASCE 7-02 6.5 and 9.5.4; SDPWS 2015 4.3', status: RECALLED },
  // The wall under a beam (src/underbeam.js)
  wallStud:     r({ value: 16, text: 'A wall of studs has one stud each 16 in, 1½ in wide, spruce-pine-fir No. 2. The plan does not say, so the usual is taken', source: 'Common practice; IBC 2000 2308.9, where some studs may stand no further apart', status: 'design rule' }),
  wallSpread:   r({ value: 4, text: 'A solid wall holds a beam with as much of its length as the beam is wide, and four times its own thickness more', source: 'ACI 318-95 14.2.4 (kept in later editions, as recalled). For brick and block no more than a slope of 2 down to 1 along, to half its height: the 2013 masonry code, 5.1.3.1, public draft', status: 'recalled, to verify' }),
  wallConcrete: r({ value: 3000, text: 'Concrete in a wall is taken as 3,000 psi. The wall is at least 4 in thick, and no more than 25 times as high as it is thick', source: 'Formula: ACI 318 14.5.2 (11.5.3 in 318-19), matched to a StructurePoint example, read 25 Dec 2026. The strength is an assumption', status: 'verified, but for the strength, which is assumed' }),
  wallBrick:    r({ value: 140, block: 70, filled: 100, least: 5.5, text: 'What a square inch of a masonry wall may be pressed with: brick 140 lb, block 70, filled block 100. At least 6 in thick by name; no more than 20 times as high as thick, 18 for block', source: 'IBC 2000 Tables 2109.3.2 and 2109.4.1 and 2109.5.2: ordinary mortar (type N), bricks of 2,500 psi, blocks of 1,000 and 1,500', status: 'read 25 Dec 2026 in the edition of 2000; the edition in force to verify' }),
  wallSeat:     r({ value: 330, text: 'Right under a beam, brick and block may be pressed with 330 lb a square inch', source: '0.33 of the strength of the masonry: the 2013 masonry code, 8.1.6, public draft. That strength is taken as 1,000 psi, for brick of 3,000 psi: IBC 2000 Table 2105.2.2.1.1; for block it is an assumption, read 25 Dec 2026', status: 'verified, but for block, which is assumed' }),
  wallUnder:    { text: 'What a beam puts on the wall it rests on, beside what that piece of wall can take. An engineer has to check it', source: 'NDS 2018 for studs, ACI 318 for concrete, IBC 2000 for brick and block. What is in the wall is assumed, and said', status: 'design rule' },
  spanAll:      { text: 'What a column or beam is asked to carry beside what it can take. An engineer has to check it', source: 'NDS 2018, AISC 360-16 (ASD), ACI 318-19; matched to published examples in tests-structure.html', status: RECALLED },
  ringBars:     { value: 6, text: 'The fewest bars in a round concrete column with a spiral or round ties; four are enough inside round ties', source: 'ACI 318-19 10.7.3.1', status: RECALLED },
  held:         { text: 'Something holds each end of a beam, and a column stands on something', source: 'Physical', status: 'physical' },
  beamClash:    { text: 'A beam does not run through a door, a stair or another beam', source: 'Physical', status: 'physical' },
  lintel:       { text: 'An opening in a wall that holds weight needs a lintel', source: 'Structural judgement; IRC 2021 R602.7', status: 'design rule' },
  caseShape:    { text: 'A run of closets or cabinets has room to turn its corners and never crosses itself', source: 'Physical', status: 'physical' },
  caseDoorway:  { text: 'Nothing is built across a door or an open doorway', source: 'Physical', status: 'physical' },
  caseWindow:   { text: 'A tall run stands in front of a window', source: 'Stroom design note', status: 'design rule' },
  wallWindow:   { text: 'Nothing that hangs on a wall hangs across a window', source: 'Stroom design note', status: 'design rule' },
  wallRoof:     { text: 'A wall inside a room under a slanted roof goes up to the roof', source: 'Stroom design note', status: 'design rule' },
  beamRoof:     { text: 'A beam drawn under a roof reaches the roof, or hangs well clear of it', source: 'Stroom design note, not a structural check', status: 'design rule' },
  roofPiece:    { text: 'Nothing stands higher than the underside of the roof over it', source: 'Physical', status: 'physical' },
  roofRest:     { text: 'Each eave of a roof has something under it: a wall, a post or a beam. Stroom only sees whether any wall is there, not whether it is strong enough', source: 'Stroom design note, not a structural check', status: 'design rule' },
  roofOpen:     { text: 'Where a roof rises over the ceiling, a wall under its edge closes it', source: 'Physical', status: 'physical' },
  slopeCeil:    read({ value: 84, low: 60, area: 70, text: 'Under a sloping ceiling, a living room or bedroom needs 70 sf where the ceiling is at least 5 ft high, and 7 ft over at least half of that', source: RCO('304.1, 304.3 and 305.1 exception 1') }),
  stairTreadDefault: { value: 11, text: 'Tread depth of a new stair (11 in)', source: 'Design default: comfortable, above the 10 in minimum', status: 'design rule' },
};

// What kind of check each rule makes (owner, 2026-12-19). Drawing is free: only geometry is always checked.
//   geometry  the drawing contradicts itself or cannot exist: always on, counted on its own
//   note      a design remark of Stroom's own (privacy, glare, a cantilever): always shown, amber, never a count of errors
//   code      building code, accessibility and planning clearances: off until asked for, advisory, never blocks or moves anything
// A check may say its own kind where one rule covers both (a wall standing in a stair is geometry; the stair's landing is code).
const GEOMETRY = ['overlap', 'doorSwing', 'doorWall', 'doorSolid', 'wallGap', 'openClash', 'roomDoor', 'openEdge', 'lotLine', 'stairUp', 'stairRest', 'stairClash', 'underStair', 'shape', 'held', 'beamClash', 'roofOpening', 'roofPiece', 'roofOpen', 'caseShape', 'caseDoorway', 'garageRoom', 'liftRoom', 'escalatorRoom', 'rests', 'pocketRoom'];
const NOTES = ['roofUnder', 'tallWall', 'standIn', 'roofCut', 'liftTravel', 'escalatorWay', 'privacy', 'bathPath', 'wakeGlare', 'morningSun', 'overhang', 'lintel', 'roofRest', 'caseWindow', 'wallWindow', 'beamRoof', 'wallRoof'];
//   garden    advice on what is planted: a switch of its own, off until asked for, never red
export const kindOf = (c) => c.kind || (GEOMETRY.includes(c.rule) ? 'geometry' : NOTES.includes(c.rule) ? 'note' : 'code');

export const CELL_IN = 6;          // one grid cell = 6 inches
export const CELL_FT = CELL_IN / 12;
export const cellsFor = (inches) => Math.ceil(inches / CELL_IN - 1e-9);

/** Ohio's own number for a house, added to a remark judged by the model code's: ' (a house in Ohio: 9 in)'. */
export const inOhio = (k) => (RULES[k].ohio == null ? '' : ` (a house in Ohio: ${RULES[k].ohio} in)`);
