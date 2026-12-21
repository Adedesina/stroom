// The detailed pieces (2026-12-20): which engine type each one is (base), its size in inches, and how its symbol is drawn (symbols.js).
// Sizes are typical ones, recalled, to verify. base decides what the checks see: a bed is a bed, a lantern is a piece of its own name.
// h 0 = a mark that blocks nothing: what hangs overhead, a tree's crown, a schematic sign.
const S = (base, name, w, d, h, rooms, kind, alias, art, more) => ({ base, name, w, d, h, rooms, kind, alias, art, ...more });
const HUNG = 'Hangs overhead: it blocks nothing on the floor and is a flat mark in 3D.', CROWN = 'The size is the spread of the crown. It blocks nothing and is a flat mark in 3D.';
const LIFT = 'A schematic sign only: it has no shaft, no door and serves no level.';
export const SYMBOLS = {
  bed_twin_made: S('bed_twin', 'Twin bed, made up', 39, 75, 24, 'Bedroom', 'Beds', 'single bed bedding duvet', ['bed', { pillows: 1 }]),
  bed_full_made: S('bed_queen', 'Full bed, made up', 54, 75, 24, 'Bedroom', 'Beds', 'double bed bedding duvet', ['bed', { pillows: 2, throwOver: false, fold: 'corner' }]),
  bed_queen_made: S('bed_queen', 'Queen bed, made up', 60, 80, 24, 'Bedroom', 'Beds', 'double bed bedding duvet throw', ['bed', { pillows: 2 }]),
  bed_king_made: S('bed_queen', 'King bed, made up', 76, 80, 24, 'Bedroom', 'Beds', 'double bed bedding duvet cushions', ['bed', { pillows: 2, cushions: 2 }]),
  bed_calking_made: S('bed_queen', 'California king bed, made up', 72, 84, 24, 'Bedroom', 'Beds', 'cal king double bed bedding duvet', ['bed', { pillows: 2, cushions: 1, fold: 'corner' }]),
  bed_bunk: S('bed_twin', 'Bunk bed', 42, 80, 65, 'Bedroom', 'Beds', 'twin over twin loft ladder kids', ['bunk']),
  crib: S('block', 'Crib', 30, 54, 40, 'Bedroom', 'Beds', 'cot baby nursery', ['crib']),
  nightstand: S('block', 'Nightstand with lamp', 20, 18, 26, 'Bedroom', 'Storage', 'bedside table night table', ['nightstand']),
  bed_bench: S('block', 'Bed-end bench', 50, 18, 18, 'Bedroom,Living', 'Seating', 'ottoman footstool', ['bench']),

  daybed: S('sofa', 'Daybed', 80, 40, 32, 'Bedroom,Living', 'Beds', 'sofa bed day bed trundle guest', ['daybed']),
  dresser: S('block', 'Dresser, 3 across', 60, 20, 32, 'Bedroom', 'Storage', 'chest of drawers credenza tv console', ['dresser']),
  closet_hotel: S('wardrobe', 'Open hotel closet with safe', 72, 24, 84, 'Bedroom', 'Storage', 'wardrobe armoire hanging rail hangers guestroom', ['closet']),
  wardrobe_slide: S('wardrobe', 'Wardrobe, sliding doors', 72, 24, 84, 'Bedroom', 'Storage', 'closet armoire bypass', ['slider']),
  luggage_rack: S('block', 'Luggage rack', 30, 18, 20, 'Bedroom', 'Storage', 'suitcase stand folding hotel guestroom', ['luggage']),

  dine_sq2: S('dining4', 'Square table for 2, set', 30, 30, 30, 'Dining,Kitchen', 'Dining tables', 'cafe bistro table', ['table', { seats: 2, ends: false, centre: '' }]),
  dine_round4: S('dining4', 'Round table for 4, set', 44, 44, 30, 'Dining,Kitchen', 'Dining tables', 'circular table place settings', ['table', { round: true, seats: 4 }]),
  dine_round6: S('dining4', 'Round table for 6, set', 60, 60, 30, 'Dining', 'Dining tables', 'circular table place settings', ['table', { round: true, seats: 6 }]),
  dine_round8: S('dining4', 'Round table for 8, set', 72, 72, 30, 'Dining', 'Dining tables', 'circular banquet table place settings', ['table', { round: true, seats: 8 }]),
  dine_rect6: S('dining4', 'Table for 6, set', 72, 36, 30, 'Dining,Kitchen', 'Dining tables', 'rectangular table place settings', ['table', { seats: 6 }]),
  dine_rect8: S('dining4', 'Table for 8, set', 90, 40, 30, 'Dining', 'Dining tables', 'rectangular table place settings runner', ['table', { seats: 8, centre: 'runner' }]),
  dine_rect10: S('dining4', 'Table for 10, set', 120, 44, 30, 'Dining', 'Dining tables', 'rectangular table place settings runner', ['table', { seats: 10, centre: 'runner' }]),
  dine_booth: S('block', 'Booth for 4', 48, 72, 36, 'Dining', 'Dining tables', 'banquette restaurant diner bench', ['booth']),
  dine_bar: S('block', 'Bar counter with 3 stools', 72, 24, 42, 'Kitchen,Dining', 'Counters', 'breakfast bar island stools', ['stools', { n: 3 }]),

  desk_task: S('desk', 'Office desk with chair', 60, 30, 30, 'Office,Bedroom', 'Desks', 'workstation computer task chair', ['desk', { screens: 1 }]),
  desk_dual: S('desk', 'Desk, two screens', 72, 30, 30, 'Office', 'Desks', 'workstation computer dual monitor task chair', ['desk', { screens: 2 }]),
  desk_l: S('desk', 'L-shaped desk', 72, 72, 30, 'Office', 'Desks', 'corner desk executive workstation', ['deskL'], { note: 'The checks take the whole square, the open corner included.' }),
  desk_pair: S('block', 'Desks for 2, face to face', 60, 60, 30, 'Office', 'Desks', 'bench desk workstation team pod', ['deskPair']),
  desk_draft: S('desk', 'Drafting table with stool', 60, 37, 36, 'Office', 'Desks', 'drawing board architect studio workstation', ['drafting']),
  meet8: S('block', 'Meeting table for 8', 120, 48, 30, 'Office', 'Meeting tables', 'conference boardroom', ['meeting', { seats: 8 }]),
  meet12: S('block', 'Meeting table for 12', 180, 54, 30, 'Office', 'Meeting tables', 'conference boardroom', ['meeting', { seats: 12 }]),
  reception: S('block', 'Reception desk', 96, 48, 42, 'Office', 'Desks', 'front desk lobby counter concierge', ['reception']),
  bookcase: S('block', 'Bookcase', 36, 12, 72, 'Office,Living,Bedroom', 'Storage', 'bookshelf shelves shelving', ['bookcase']),

  wc_tank: S('toilet', 'Toilet with tank, long bowl', 20, 28, 30, 'Bath', 'Toilets', 'wc water closet loo elongated', ['toilet']),
  wc_wall: S('toilet', 'Wall-hung toilet', 15, 22, 16, 'Bath', 'Toilets', 'wc water closet loo floating', ['toilet', { wall: true }]),
  bidet: S('block', 'Bidet', 15, 22, 16, 'Bath', 'Toilets', '', ['bidet']),
  sink_single: S('vanity', 'Vanity with basin', 30, 21, 34, 'Bath', 'Sinks', 'sink washbasin lavatory', ['vanity']),
  sink_double: S('vanity', 'Double vanity', 60, 22, 34, 'Bath', 'Sinks', 'two sinks washbasin lavatory his hers', ['vanity', { basins: 2 }]),
  sink_pedestal: S('vanity', 'Pedestal sink', 22, 18, 34, 'Bath', 'Sinks', 'washbasin basin lavatory', ['pedestal']),
  shower_sq: S('shower', 'Shower with glass doors', 36, 36, 80, 'Bath', 'Showers and tubs', 'shower stall enclosure', ['shower']),
  shower_seat: S('shower', 'Shower with seat', 60, 36, 80, 'Bath', 'Showers and tubs', 'walk in shower bench', ['shower', { seat: true }]),
  tub_alcove: S('tub', 'Alcove bathtub', 60, 32, 20, 'Bath', 'Showers and tubs', 'bath tub', ['tub']),
  tub_free: S('tub', 'Freestanding bathtub', 66, 32, 23, 'Bath', 'Showers and tubs', 'bath tub soaking oval', ['tub', { free: true }]),

  lantern_paper: S('block', 'Paper lantern, hanging', 20, 20, 0, 'Living,Dining,Bedroom', 'Lanterns', 'pendant light lamp round', ['lantern', { shape: 'round', hung: true }], { note: HUNG }),
  lantern_square: S('block', 'Framed lantern, hanging', 14, 14, 0, 'Living,Dining,Outside', 'Lanterns', 'pendant light lamp square porch', ['lantern', { shape: 'square', hung: true }], { note: HUNG }),
  lantern_star: S('block', 'Star lantern, hanging', 18, 18, 0, 'Living,Dining', 'Lanterns', 'pendant light lamp moroccan octagonal', ['lantern', { shape: 'star', hung: true }], { note: HUNG }),
  lantern_floor: S('block', 'Floor lantern', 12, 12, 24, 'Living,Outside', 'Lanterns', 'candle light lamp patio square', ['lantern', { shape: 'square' }]),

  // drawn for the Studio (2026-12-21)
  sofa2: S('sofa', 'Sofa for 2', 62, 35, 34, 'Living', 'Seating', 'loveseat couch', ['sofa', { seats: 2 }]),
  sofa_l: S('sofa', 'Sofa with chaise', 104, 64, 34, 'Living', 'Seating', 'sectional corner couch', ['sofa', { seats: 3, chaise: 1 }]),
  lounge: S('armchair', 'Lounge chair and stool', 33, 58, 34, 'Living', 'Seating', 'recliner ottoman footstool', ['lounge']),
  coffee: S('block', 'Coffee table', 48, 24, 16, 'Living', 'Tables', 'low table', ['coffee']),
  coffee_r: S('block', 'Round coffee table', 36, 36, 16, 'Living', 'Tables', 'low table', ['coffee', { round: true }]),
  side: S('block', 'Side table with lamp', 20, 20, 24, 'Living,Bedroom', 'Tables', 'end table', ['side']),
  island: S('block', 'Island with 3 stools', 84, 38, 36, 'Kitchen', 'Counters', 'breakfast bar', ['island']),
  range: S('block', 'Range', 30, 27, 36, 'Kitchen', 'Appliances', 'stove oven cooker hob', ['range']),
  plant: S('block', 'Potted plant', 26, 26, 48, 'Living,Office', 'Planting', 'pot houseplant', ['plant']),
  rug: S('block', 'Rug', 96, 66, 0, 'Living,Bedroom', 'Rugs', 'carpet', ['rug'], { note: 'It lies on the floor and blocks nothing.' }),

  tree_broad: S('block', 'Broadleaf tree', 240, 240, 0, 'Outside', 'Trees', 'oak maple deciduous crown canopy', ['tree', { kind: 'broad' }], { note: CROWN }),
  tree_broad_s: S('block', 'Small broadleaf tree', 132, 132, 0, 'Outside', 'Trees', 'ornamental cherry deciduous crown canopy', ['tree', { kind: 'broad', seed: 23, lobes: 10 }], { note: CROWN }),
  tree_conifer: S('block', 'Conifer', 168, 168, 0, 'Outside', 'Trees', 'pine spruce fir evergreen crown', ['tree', { kind: 'conifer' }], { note: CROWN }),
  tree_palm: S('block', 'Palm', 180, 180, 0, 'Outside', 'Trees', 'fronds tropical crown', ['tree', { kind: 'palm' }], { note: CROWN }),
  tree_multi: S('block', 'Multi-stem tree', 156, 156, 0, 'Outside', 'Trees', 'birch clump crown', ['tree', { kind: 'multi' }], { note: CROWN }),
  tree_bare: S('block', 'Bare winter tree', 216, 216, 0, 'Outside', 'Trees', 'leafless branches deciduous crown', ['tree', { kind: 'bare' }], { note: CROWN }),
  shrub: S('block', 'Shrub', 48, 48, 0, 'Outside', 'Trees', 'bush hedge plant', ['tree', { kind: 'shrub' }], { note: CROWN }),

  lift_mark: S('block', 'Lift sign, schematic', 80, 65, 0, 'Circulation', 'Lift signs', 'elevator', ['liftMark'], { note: LIFT, does: 'lift' }),
  lift_bank: S('block', 'Lift bank sign for 2, schematic', 160, 65, 0, 'Circulation', 'Lift signs', 'elevator elevators', ['liftMark', { kind: 'bank' }], { note: LIFT, does: 'lift' }),
};
