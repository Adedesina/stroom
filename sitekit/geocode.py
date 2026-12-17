"""Address -> a point, and which county it is in (which decides the parcel source).

US addresses: the US Census Bureau geocoder (public, no key). It also returns the county, so the lookup can pick the
county's own parcel service. Elsewhere: OpenStreetMap Nominatim (usage policy: light use, identified client).
"""
import re
from .net import get_json, SourceError

CENSUS = 'https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress'
NOMINATIM = 'https://nominatim.openstreetmap.org/search'


def parse_latlon(q):
    m = re.fullmatch(r'\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*', q or '')
    if not m:
        return None
    lat, lon = float(m.group(1)), float(m.group(2))
    return (lat, lon) if -90 <= lat <= 90 and -180 <= lon <= 180 else None


def census(q):
    d = get_json(CENSUS, {'address': q, 'benchmark': 'Public_AR_Current', 'vintage': 'Current_Current', 'layers': 'Counties', 'format': 'json'}, timeout=20)
    m = d.get('result', {}).get('addressMatches') or []
    if not m:
        return None
    x = m[0]
    c = (x.get('geographies', {}).get('Counties') or [{}])[0]
    return {'lat': x['coordinates']['y'], 'lon': x['coordinates']['x'], 'matched': x['matchedAddress'], 'county_fips': c.get('GEOID'),
            'county': c.get('NAME'), 'state': (x.get('addressComponents') or {}).get('state'), 'country_code': 'us',
            'geocoder': 'US Census Bureau geocoder', 'note': 'a point interpolated along the street, not the building'}


def nominatim(q):
    d = get_json(NOMINATIM, {'q': q, 'format': 'jsonv2', 'limit': 1, 'addressdetails': 1}, timeout=15)
    if not d:
        return None
    x = d[0]
    return {'lat': float(x['lat']), 'lon': float(x['lon']), 'matched': x.get('display_name'), 'county_fips': None, 'county': None,
            'country_code': (x.get('address') or {}).get('country_code'),
            'geocoder': 'OpenStreetMap Nominatim', 'note': 'OpenStreetMap place match'}


def geocode(q):
    ll = parse_latlon(q)
    if ll:
        return {'lat': ll[0], 'lon': ll[1], 'matched': f'{ll[0]:.6f}, {ll[1]:.6f}', 'county_fips': None, 'county': None, 'geocoder': 'typed coordinates', 'note': ''}
    errors = []
    for f in (census, nominatim):
        try:
            r = f(q)
            if r:
                return r
        except SourceError as e:
            errors.append(f'{f.__name__}: {e}')
    if errors:
        raise SourceError('; '.join(errors))
    return None


def candidates(q, n=6):
    """Up to n places that match the text, best first, each with where it is: the person chooses, nothing is guessed.
    US addresses from the Census geocoder (exact address matches), then places from Nominatim (towns, streets, landmarks)."""
    ll = parse_latlon(q)
    if ll:
        return [{'lat': ll[0], 'lon': ll[1], 'label': f'{ll[0]:.6f}, {ll[1]:.6f}', 'kind': 'coordinates', 'geocoder': 'typed coordinates'}]
    out, errors = [], []
    try:
        d = get_json(CENSUS.replace('/geographies/', '/locations/'), {'address': q, 'benchmark': 'Public_AR_Current', 'format': 'json'}, timeout=15, retries=0)
        for x in (d.get('result', {}).get('addressMatches') or [])[:n]:
            out.append({'lat': x['coordinates']['y'], 'lon': x['coordinates']['x'], 'label': x['matchedAddress'], 'kind': 'address', 'geocoder': 'US Census Bureau geocoder'})
    except SourceError as e:
        errors.append(f'census: {e}')
    if len(out) < n:
        try:
            d = get_json(NOMINATIM, {'q': q, 'format': 'jsonv2', 'limit': n, 'addressdetails': 0}, timeout=12, retries=0)
            for x in d or []:
                lat, lon = float(x['lat']), float(x['lon'])
                if any(abs(lat - o['lat']) < 2e-4 and abs(lon - o['lon']) < 2e-4 for o in out):
                    continue
                out.append({'lat': lat, 'lon': lon, 'label': x.get('display_name'), 'kind': x.get('type') or 'place', 'geocoder': 'OpenStreetMap Nominatim'})
        except SourceError as e:
            errors.append(f'nominatim: {e}')
    if not out and errors:
        raise SourceError('; '.join(errors))
    return out[:n]
