"""Franklin County, Ohio (Columbus): the County Auditor's and County Engineer's public GIS services.

Only named, non-personal fields are ever requested: never owner, mailing, sale or value fields, which the same
parcel layer also holds. This file translates the county's own field names into the common terms normalize.py uses.
"""
import re
from ..net import get_json

NAME = 'Franklin County, Ohio'
FIPS = {'39049'}
TZ = 'America/New_York'
PARCEL_ID = re.compile(r'\d{3}-\d{6}(-\d{2})?')
HOST = 'https://gis.franklincountyohio.gov/hosting/rest/services'
PARCELS = HOST + '/ParcelFeatures/Parcel_Features/MapServer/0'
REF = HOST + '/BaseMap/Reference_Data/MapServer'
FOOTPRINTS, PAVEMENT = REF + '/1', REF + '/2'
LOCATOR = HOST + '/Locators/GIS_LBRS_Locator/GeocodeServer/findAddressCandidates'
PARCEL_FIELDS = 'PARCELID,ACRES,CLASSCD,CLASSDSCRP,SITEADDRESS,FLOORCOUNT'

SOURCES = {
    'parcels': {'name': 'Franklin County Auditor, tax parcels', 'url': PARCELS, 'licence': 'public record',
                'accuracy': 'GIS map polygons, not a survey (about a metre)'},
    'buildings': {'name': 'Franklin County, building footprints (base and roof elevations)', 'url': FOOTPRINTS, 'licence': 'public record',
                  'accuracy': 'roof height in feet as published; the county does not state the method or date per building'},
    'edges': {'name': 'Franklin County, pavement edges', 'url': PAVEMENT, 'licence': 'public record',
              'accuracy': 'edge-of-pavement lines; layer names are hand-typed and include misspellings, normalised here'},
    'address': {'name': 'Franklin County LBRS address locator', 'url': LOCATOR, 'licence': 'public record', 'accuracy': 'address points on the building'},
}

# Vacant land in Ohio's land-use classification (the same codes statewide). Verified 17 Dec 2026 against Franklin County's
# own class descriptions: 100 and 110 agricultural vacant land, 300 industrial vacant land, 400 commercial vacant land,
# 500 residential vacant land.
VACANT = {100, 110, 300, 400, 500}
VACANT_BASIS = 'Ohio land-use class 100/110/300/400/500 (vacant land) on the county record'


def is_vacant(code):
    try:
        return int(str(code).strip()) in VACANT
    except (TypeError, ValueError):
        return False


BOX = (39.75, -83.26, 40.16, -82.75)     # (south, west, north, east): roughly the county, for the map and for points with no county code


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
    """The county's own address point (on the building), or None."""
    street = address.split(',')[0].strip()       # the locator matches the street line only ("1972 N High St")
    d = get_json(LOCATOR, {'SingleLine': street, 'outSR': 4326, 'maxLocations': 1, 'f': 'json'}, timeout=15)
    c = (d.get('candidates') or [None])[0]
    if not c or c.get('score', 0) < 85:
        return None
    return {'lat': c['location']['y'], 'lon': c['location']['x'], 'matched': c['address']}


def parcel_at(lat, lon):
    return [parcel(f) for f in _q(PARCELS, {'geometry': f'{lon},{lat}', 'geometryType': 'esriGeometryPoint', 'spatialRel': 'esriSpatialRelIntersects', 'outFields': PARCEL_FIELDS})]


def parcel_by_id(pid):
    return [parcel(f) for f in _q(PARCELS, {'where': f"PARCELID='{pid}'", 'outFields': PARCEL_FIELDS})]


# ---- the county's fields -> common terms ----
def parcel(f):
    p = f['properties']
    return {'geometry': f['geometry'], 'id': p.get('PARCELID'), 'address': p.get('SITEADDRESS'), 'acres': p.get('ACRES'),
            'use': f"{p.get('CLASSCD')} {(p.get('CLASSDSCRP') or '').title()}".strip(), 'floors': p.get('FLOORCOUNT'),
            'vacant': is_vacant(p.get('CLASSCD')), 'vacant_basis': VACANT_BASIS}


def building(f):
    p = f['properties']
    h = p.get('Roof_Height')
    out = {'geometry': f['geometry'], 'id': f"fc-{p.get('OBJECTID')}"}
    if h and 1 < h < 1200:
        out['height_ft'], out['basis'], out['note'] = h, 'measured', f'county roof height {h:.1f} ft above the base'
    if p.get('Base_Elev') is not None:
        out['base_elev_ft'] = p['Base_Elev']
    return out


def edge(f, layer_kind):
    p = f['properties']
    kind, corrected = layer_kind(p.get('Layer'))
    return {'geometry': f['geometry'], 'id': f"fc-pv-{p.get('OBJECTID')}", 'kind': kind, 'corrected': corrected,
            'raw': {'layer': p.get('Layer'), 'type': p.get('Type')}}


def context(bbox, layer_kind):
    """Everything around the lot, in common terms: parcels, buildings, pavement edges (lines), surfaces (none here)."""
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=3) as ex:
        a = ex.submit(_q, PARCELS, {**_env(bbox), 'outFields': PARCEL_FIELDS})
        b = ex.submit(_q, FOOTPRINTS, {**_env(bbox), 'outFields': 'OBJECTID,Base_Elev,Roof_Elev,Roof_Height'})
        c = ex.submit(_q, PAVEMENT, {**_env(bbox), 'outFields': 'OBJECTID,Layer,Type'})
        return {'parcels': [parcel(f) for f in a.result()], 'buildings': [building(f) for f in b.result()],
                'edges': [edge(f, layer_kind) for f in c.result()], 'surfaces': []}


def parcels_in(bbox):
    """Every parcel in a box, light (for the map): the same common terms."""
    from .arcgis import query, env
    return [parcel(f) for f in query(PARCELS, {**env(bbox), 'outFields': PARCEL_FIELDS}, pages=3, page_size=1000)]
