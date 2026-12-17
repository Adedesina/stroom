"""Harris County, Texas (Houston): the Harris Central Appraisal District's parcels, published on the County's GIS.
Only named, non-personal fields are requested: never owner, mailing, sale or value-by-owner fields, which the same layer
also holds. Parcels only: buildings, roads and sidewalks come from OpenStreetMap here."""
import re
from .arcgis import query, env

NAME = 'Harris County, Texas'
FIPS = {'48201'}
TZ = 'America/Chicago'
PARCEL_ID = re.compile(r'\d{13}')
PARCELS = 'https://www.gis.hctx.net/arcgis/rest/services/HCAD/Parcels/MapServer/0'
PARCEL_FIELDS = 'HCAD_NUM,site_str_num,site_str_pfx,site_str_name,site_str_sfx,site_str_sfx_dir,site_city,state_class,acreage_1,bld_value'
SOURCES = {
    'parcels': {'name': 'Harris Central Appraisal District parcels (Harris County GIS)', 'url': PARCELS, 'licence': 'public record', 'accuracy': 'GIS map polygons, not a survey'},
}
# Texas property classes for vacant land (recalled, to verify against the Comptroller's category codes): C1, C2, C3 vacant lots and tracts. A parcel counts as vacant only when its class starts with C AND the record shows no building value.
VACANT = {'C1', 'C2', 'C3'}
VACANT_BASIS = 'Texas property class C1/C2/C3 (recalled, to verify) and no building value on record'


BOX = (29.49, -95.97, 30.17, -94.91)     # (south, west, north, east): roughly the county, for the map and for points with no county code


def covers(lat, lon):
    return BOX[0] <= lat <= BOX[2] and BOX[1] <= lon <= BOX[3]


def locate(address):
    return None          # no county address locator used here: the Census point, then the parcel under it


def parcel(f):
    p = f['properties']
    vac = str(p.get('state_class') or '').strip() in VACANT and not (p.get('bld_value') or 0)
    num = p.get('site_str_num') or ''
    street = ' '.join(str(x).strip() for x in (num if num else '', p.get('site_str_pfx'), p.get('site_str_name'), p.get('site_str_sfx'), p.get('site_str_sfx_dir')) if x and str(x).strip())
    addr = ', '.join(x for x in (street, (p.get('site_city') or '').strip()) if x)
    return {'geometry': f['geometry'], 'id': p.get('HCAD_NUM'), 'address': addr or None, 'acres': p.get('acreage_1'),
            'use': f"class {p.get('state_class')}" if p.get('state_class') else '', 'floors': None, 'vacant': vac, 'vacant_basis': VACANT_BASIS}


def parcel_at(lat, lon):
    return [parcel(f) for f in query(PARCELS, {'geometry': f'{lon},{lat}', 'geometryType': 'esriGeometryPoint', 'spatialRel': 'esriSpatialRelIntersects', 'outFields': PARCEL_FIELDS})]


def parcel_by_id(pid):
    pid = re.sub(r'\D', '', pid)
    return [parcel(f) for f in query(PARCELS, {'where': f"HCAD_NUM='{pid}'", 'outFields': PARCEL_FIELDS})]


def parcels_in(bbox):
    return [parcel(f) for f in query(PARCELS, {**env(bbox), 'outFields': PARCEL_FIELDS}, pages=3, page_size=1000)]


def context(bbox, layer_kind=None):
    return {'parcels': parcels_in(bbox), 'buildings': [], 'edges': [], 'surfaces': []}
