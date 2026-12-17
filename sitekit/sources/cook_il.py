"""Cook County, Illinois (Chicago): the County's public GIS, current parcels with the Assessor's class.
Only named, non-personal fields are requested: never owner, mailing, sale or value-by-owner fields, which the same layer
also holds. Parcels only: buildings, roads and sidewalks come from OpenStreetMap here."""
import re
from .arcgis import query, env

NAME = 'Cook County, Illinois'
FIPS = {'17031'}
TZ = 'America/Chicago'
PARCEL_ID = re.compile(r'\d{2}-?\d{2}-?\d{3}-?\d{3}(-?\d{4})?')
PARCELS = 'https://gis.cookcountyil.gov/traditional/rest/services/cookVwrDynmc/MapServer/44'
PARCEL_FIELDS = 'PIN14,Address,City,Zip_Code,BLDGClass,BldgSqft,LandSqft'
SOURCES = {
    'parcels': {'name': 'Cook County GIS, current parcels (Assessor class)', 'url': PARCELS, 'licence': 'public record', 'accuracy': 'GIS map polygons, not a survey'},
}
# Assessor classes for vacant land (recalled, to verify against the Assessor's class definitions): 100 vacant land, 190 minor improvement on vacant land, 241 vacant land next to a home in common ownership. A parcel counts as vacant only when its class is one of these AND the record shows no building area.
VACANT = {'100', '190', '241'}
VACANT_BASIS = 'Cook County Assessor class 100/190/241 (recalled, to verify) and no building area on record'


BOX = (41.46, -88.27, 42.16, -87.52)     # (south, west, north, east): roughly the county, for the map and for points with no county code


def covers(lat, lon):
    return BOX[0] <= lat <= BOX[2] and BOX[1] <= lon <= BOX[3]


def locate(address):
    return None          # no county address locator used here: the Census point, then the parcel under it


def parcel(f):
    p = f['properties']
    vac = str(p.get('BLDGClass') or '').strip() in VACANT and not (p.get('BldgSqft') or 0)
    addr = ', '.join(x for x in (p.get('Address'), p.get('City')) if x)
    acres = round(p['LandSqft'] / 43560, 3) if p.get('LandSqft') else None
    return {'geometry': f['geometry'], 'id': p.get('PIN14'), 'address': addr or None, 'acres': acres,
            'use': f"class {p.get('BLDGClass')}" if p.get('BLDGClass') else '', 'floors': None, 'vacant': vac, 'vacant_basis': VACANT_BASIS}


def parcel_at(lat, lon):
    return [parcel(f) for f in query(PARCELS, {'geometry': f'{lon},{lat}', 'geometryType': 'esriGeometryPoint', 'spatialRel': 'esriSpatialRelIntersects', 'outFields': PARCEL_FIELDS})]


def parcel_by_id(pid):
    pid = re.sub(r'\D', '', pid)
    return [parcel(f) for f in query(PARCELS, {'where': f"PIN14='{pid}'", 'outFields': PARCEL_FIELDS})]


def parcels_in(bbox):
    return [parcel(f) for f in query(PARCELS, {**env(bbox), 'outFields': PARCEL_FIELDS}, pages=3, page_size=2000)]


def context(bbox, layer_kind=None):
    return {'parcels': parcels_in(bbox), 'buildings': [], 'edges': [], 'surfaces': []}
