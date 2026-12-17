// Where the sun is, seen from the plan. Sun positions come from SunCalc (vendored, BSD-2).
// Plan frame: x = plan right, y = plan down. site.north = compass bearing (deg) that plan-up faces.
import '../vendor/suncalc.js';
const SC = globalThis.SunCalc;

// Default location is a user setting, not site data: the shell stays a labelled test shell.
export const DEFAULT_SITE = { place: 'Columbus, Ohio', lat: 39.9612, lon: -82.9988, tz: 'America/New_York', north: 0 };

// Three days that bracket the year.
export const SEASONS = [
  { key: 'winter', label: '21 Dec', m: 12, d: 21 },
  { key: 'equinox', label: '20 Mar', m: 3, d: 20 },
  { key: 'summer', label: '21 Jun', m: 6, d: 21 },
];
const YEAR = 2026;

const fmtCache = new Map();
function tzOffsetMin(tz, t) {
  let f = fmtCache.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); fmtCache.set(tz, f); }
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - t) / 60000;
}

// Wall-clock time at the site -> real instant.
export function siteDate(site, m, d, minutes) {
  const guess = Date.UTC(YEAR, m - 1, d, 0, minutes);
  let t = guess - tzOffsetMin(site.tz, guess) * 60000;
  t = guess - tzOffsetMin(site.tz, t) * 60000;
  return new Date(t);
}

const posCache = new Map();
// Sun at a wall-clock minute on a season day, with its direction in the plan.
export function sunAt(site, season, minutes) {
  const key = `${site.lat},${site.lon},${site.tz},${site.north},${season.key},${minutes}`;
  let r = posCache.get(key);
  if (r) return r;
  const p = SC.getPosition(siteDate(site, season.m, season.d, minutes), site.lat, site.lon);
  const az = ((p.azimuth * 180) / Math.PI + 180 + 360) % 360;        // compass bearing, from north, clockwise
  const alt = (p.altitude * 180) / Math.PI;
  const rel = ((az - (site.north || 0)) * Math.PI) / 180;
  r = { az, alt, up: alt > 0.5, tanAlt: Math.tan(p.altitude), dx: Math.sin(rel), dy: -Math.cos(rel) };
  if (posCache.size > 20000) posCache.clear();
  posCache.set(key, r);
  return r;
}

export function sunTimes(site, season) {
  const t = SC.getTimes(siteDate(site, season.m, season.d, 720), site.lat, site.lon);
  const toMin = (dt) => { if (!dt || isNaN(dt)) return null; return Math.round((dt.getTime() - siteDate(site, season.m, season.d, 0).getTime()) / 60000); };
  return { rise: toMin(t.sunrise), set: toMin(t.sunset) };
}

export const clock = (m) => { const h = Math.floor(m / 60), mm = Math.round(m % 60), ap = h >= 12 ? 'pm' : 'am', hh = h % 12 || 12; return `${hh}:${String(mm).padStart(2, '0')} ${ap}`; };
export const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
