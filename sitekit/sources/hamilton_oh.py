"""Hamilton County, Ohio (Cincinnati): CAGIS, the county and city's shared GIS.

Different from Franklin County in almost every way, which is the point of normalising: parcels carry the address in
three fields; buildings carry a height in feet and the county's own storey estimate; pavement, sidewalks, driveways
and parking come as filled areas, not edge lines. Only non-personal fields are requested (never owner or mailing).
"""
import re
from ..net import get_json

NAME = 'Hamilton County, Ohio'
FIPS = {'39061'}
TZ = 'America/New_York'
PARCEL_ID = re.compile(r'\d{12}')
HOST = 'https://cagisonline.hamilton-co.org/arcgis/rest/services'
PARCELS = HOST + '/COUNTYWIDE/Cadastral/MapServer/0'
PLAN = HOST + '/COUNTYWIDE/PlanimetricLayers/MapServer'
BUILDINGS = PLAN + '/6'
SURFACES = {'road': PLAN + '/3', 'sidewalk': PLAN + '/4', 'drive': PLAN + '/0', 'parking': PLAN + '/2'}
LOCATOR = HOST + '/CAGIS_Address_Locator/GeocodeServer/findAddressCandidates'
PARCEL_FIELDS = 'PARCELID,CLASS,ADDRNO,ADDRST,ADDRSF'

SOURCES = {
    'parcels': {'name': 'Hamilton County (CAGIS), parcels', 'url': PARCELS, 'licence': 'public record', 'accuracy': 'GIS map polygons, not a survey'},
    'buildings': {'name': 'Hamilton County (CAGIS), building polygons with heights', 'url': BUILDINGS, 'licence': 'public record',
                  'accuracy': 'height in feet as published; storeys and estimated heights where no height is recorded'},
    'surfaces': {'name': 'Hamilton County (CAGIS), road pavement, sidewalks, driveways and parking', 'url': PLAN, 'licence': 'public record',
                 'accuracy': 'mapped areas (planimetric), the real extent of pavement'},
    'address': {'name': 'CAGIS address locator', 'url': LOCATOR, 'licence': 'public record', 'accuracy': 'address points'},
}

# Vacant land in Ohio's land-use classification (the same codes statewide). Verified 17 Dec 2026 against Franklin County's
# class descriptions (Hamilton publishes the codes only): 100 and 110 agricultural vacant land, 300 industrial vacant land, 400 commercial vacant land,
# 500 residential vacant land.
VACANT = {100, 110, 300, 400, 500}
VACANT_BASIS = 'Ohio land-use class 100/110/300/400/500 (vacant land) on the county record'


def is_vacant(code):
    try:
        return int(str(code).strip()) in VACANT
    except (TypeError, ValueError):
        return False


BOX = (39.02, -84.83, 39.32, -84.25)     # (south, west, north, east): roughly the county, for the map and for points with no county code


def covers(lat, lon):
    return BOX[0] <= lat <= BOX[2] and BOX[1] <= lon <= BOX[3]


def _q(layer, params):
    base = {'f': 'geojson', 'outSR': 4326, 'inSR': 4326, 'returnGeometry': 'true'}
    base.update(params)
    return get_json(layer + '/query', base, timeout=25, retries=1).get('features', [])


def _env(bbox):
    s, w, n, e = bbox
    return {'geometry': f'{w},{s},{e},{n}', 'geometryType': 'esriGeometryEnvelope', 'spatialRel': 'esriSpatialRelIntersects'}


def locate(address):
    street = address.split(',')[0].strip()
    d = get_json(LOCATOR, {'SingleLine': street, 'outSR': 4326, 'maxLocations': 1, 'f': 'json'}, timeout=15)
    c = (d.get('candidates') or [None])[0]
    if not c or c.get('score', 0) < 85:
        return None
    return {'lat': c['location']['y'], 'lon': c['location']['x'], 'matched': c['address']}


def parcel(f):
    p = f['properties']
    addr = ' '.join(str(x) for x in (p.get('ADDRNO'), p.get('ADDRST'), p.get('ADDRSF')) if x)
    return {'geometry': f['geometry'], 'id': p.get('PARCELID'), 'address': addr or None, 'acres': None,
            'use': f"class {p.get('CLASS')}" if p.get('CLASS') is not None else '', 'floors': None,
            'vacant': is_vacant(p.get('CLASS')), 'vacant_basis': VACANT_BASIS}


def parcel_at(lat, lon):
    return [parcel(f) for f in _q(PARCELS, {'geometry': f'{lon},{lat}', 'geometryType': 'esriGeometryPoint', 'spatialRel': 'esriSpatialRelIntersects', 'outFields': PARCEL_FIELDS})]


def parcel_by_id(pid):
    return [parcel(f) for f in _q(PARCELS, {'where': f"PARCELID='{pid}'", 'outFields': PARCEL_FIELDS})]


def building(f):
    p = f['properties']
    out = {'geometry': f['geometry'], 'id': f"hc-{p.get('OBJECTID')}"}
    if p.get('BNAME'):
        out['name'] = p['BNAME']
    h, st, est = p.get('HEIGHT_IN_FEET'), p.get('STORYABOVE'), p.get('EST_H_FEET')
    if h and 3 < h < 1200:
        out['height_ft'], out['basis'], out['note'] = h, 'measured', f'county height {h} ft'
    elif st and 0 < st < 120:
        out['storeys'], out['basis'], out['note'] = st, 'storeys', f'{st} storeys on the county record'
    elif est and 3 < est < 1200:
        out['height_ft'], out['basis'], out['note'] = est, 'estimated', f'county estimate {est} ft'
    return out


def context(bbox, layer_kind=None):
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=6) as ex:
        a = ex.submit(_q, PARCELS, {**_env(bbox), 'outFields': PARCEL_FIELDS})
        b = ex.submit(_q, BUILDINGS, {**_env(bbox), 'outFields': 'OBJECTID,BNAME,HEIGHT_IN_FEET,EST_H_FEET,STORYABOVE'})
        s = {k: ex.submit(_q, url, {**_env(bbox), 'outFields': 'OBJECTID'}) for k, url in SURFACES.items()}
        surfaces = [{'geometry': f['geometry'], 'id': f"hc-{k}-{f['properties'].get('OBJECTID')}", 'kind': k} for k, fut in s.items() for f in fut.result()]
        return {'parcels': [parcel(f) for f in a.result()], 'buildings': [building(f) for f in b.result()], 'edges': [], 'surfaces': surfaces}


def parcels_in(bbox):
    from .arcgis import query, env
    return [parcel(f) for f in query(PARCELS, {**env(bbox), 'outFields': PARCEL_FIELDS}, pages=3, page_size=1000)]
