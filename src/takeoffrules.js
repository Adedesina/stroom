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
