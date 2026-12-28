// takeoffrules.js: the numbers a materials list needs, each with where it comes from. A number that was only recalled, or seen second-hand, says so on the sheet too.
export const TAKEOFF = {
  boards: {
    plain: { name: '½ in drywall', where: 'walls and ceilings' },
    damp: { name: '½ in damp-room drywall', where: 'bathrooms' },
    fire: { name: '⅝ in Type X drywall', where: 'garage ceiling, under rooms', source: 'IRC table R302.6: a garage under rooms people live in. Recalled, to verify' },
  },
  sizes: { eight: { name: '4 × 8 ft', sf: 32 }, twelve: { name: '4 × 12 ft', sf: 48 } },
  waste: { value: 0.1, text: '10% more for cuts and breakage', source: 'Common practice for houses; 15% where there are many corners. Second-hand' },
  screws: { value: 1, text: 'about one screw for each square foot', source: '28 to 32 for a 4 × 8 sheet on studs 16 in apart. Second-hand' },
  mud: { value: 0.9, text: '0.9 gallon of joint compound for 100 sq ft', source: 'A figure credited to USG, second-hand; other guides say up to 3' },
  tape: { value: 400, text: '400 ft of tape for 1,000 sq ft', source: 'Recalled, to verify' },
  // for a 4 x 8 sheet. seen: the lowest and the highest found; each: the one filled in until another is typed. Prices of one store, not an average
  price: { plain: { each: 14.28, seen: [12.98, 16.98] }, damp: { each: 19.78, seen: [19.78, 25.98] }, fire: { each: 19.2, seen: [17.78, 22.58] }, source: 'Home Depot listings seen on 27 Dec 2026, some of them months old. Prices differ by store, and a big order costs less a sheet' },
  hours: { value: [28, 36], text: '28 to 36 hours of work for 1,000 sq ft, hung, taped and finished', source: 'The middle range of a 2026 cost guide; other sources differ a lot' },
  labor: { value: [0.9, 2.25], text: 'Labor at $0.90 to $2.25 a sq ft', source: 'Angi for Houston, a consumer guide, seen on 27 Dec 2026' },
  crew: { value: 3, day: 8 },
};
// the frame. price: [lowest seen, likely, highest seen], for one foot or one sheet. likely is the middle of what was seen, not an average of sales
export const FRAMING = {
  every: { value: 16, text: 'studs, joists and rafters 16 in apart', source: 'Common practice for houses' },
  tall: { value: 120, text: 'an outside wall over 10 ft tall has 2 × 6 studs at least', source: 'IRC table R602.3(5), as quoted by others. To verify against the code text' },
  inside: { value: 168, text: 'an inside wall over 14 ft tall has 2 × 6 studs', source: 'IRC table R602.3(5), walls that carry nothing. Recalled, to verify' },
  block: { value: 120, text: 'one row of blocking in a wall over 10 ft tall', source: 'IRC R302.11, fire-blocking every 10 ft. Recalled, to verify' },
  wide: { value: 72, text: 'an outside opening over 6 ft wide gets an allowance for a beam', source: 'Our own line between a common header and a beam somebody has to size' },
  waste: { value: [0.1, 0.1, 0.15], text: '10% more for cuts and bad pieces, 15% in the high figure', source: '10 to 15% in takeoff guides. Second-hand' },
  rule: { value: [1, 1.25], text: '1 to 1.25 studs for each foot of wall', source: 'JLC Field Guide, for studs 16 in apart' },
  price: { '2x4': [0.41, 0.55, 0.76], '2x6': [0.45, 0.8, 1.25], '2x8': null, '2x10': [1.08, 1.46, 1.76], lvl: [6.32, 7.75, 10.5], joist: [3.13, 5.25, 7.83], sub: [21.3, 26.63, 36.2], osb: [10.91, 12.5, 13.63] },
  from: 'Listings seen on 28 Dec 2026, some of them months old: Home Depot for lumber and panels, several yards for I-joists and LVL. Lumber moves from week to week and by store',
  labor: { value: [6, 8, 12], text: 'Labor at $6 to $12 a sq ft of floor', source: 'Homeyou says $6 to $8 for Houston; BuildIntel says $8 to $12 for the South. Seen on 28 Dec 2026' },
  days: { value: [5, 10], text: '5 to 10 working days for a framing crew', source: 'Texas Association of Builders, for a common house. This one is taller and has more corners' },
};
