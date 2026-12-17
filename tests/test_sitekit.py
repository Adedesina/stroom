"""Site lookup normalising, offline. Run: python3 tests/test_sitekit.py   (or pytest)

The inputs below are LABELLED TEST DATA, written by hand to pin down each rule; nothing here stands for a real
place. Real lookups are checked by hand in the app (see docs/site/FORMAT.md)."""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from sitekit.normalize import pave_layer, num, road_width, road_kind, build, STOREY_M, FT
from sitekit.geo import Local, offset_line, area
from sitekit.sources.franklin_oh import building as fc_building
from sitekit.sources.hamilton_oh import building as hc_building, parcel as hc_parcel
from sitekit import timezones

L = Local(40.0, -83.0)


def sq(cx, cy, r):   # a square of half-size r metres around (cx, cy) metres, as a lon/lat GeoJSON polygon
    pts = [L.ll(cx + dx, cy + dy) for dx, dy in ((-r, -r), (r, -r), (r, r), (-r, r), (-r, -r))]
    return {'type': 'Polygon', 'coordinates': [[list(p) for p in pts]]}


def way(i, tags, pts):
    return {'type': 'way', 'id': i, 'tags': tags, 'geometry': [dict(zip(('lon', 'lat'), L.ll(*p))) for p in pts]}


def ctx(**k):
    return {'query': {'text': 'test'}, 'radius': 100, 'sources': {}, 'warnings': [], 'src_keys': {}, **k}


def test_pavement_layer_names_with_typos():
    assert pave_layer('ROADWAYS') == ('road', None)
    assert pave_layer('ROPADWAYS') == ('road', 'ROPADWAYS')       # a misspelling is read as the closest real name, and said
    assert pave_layer('PATHSWAYS') == ('path', 'PATHSWAYS')
    assert pave_layer('DRIVES]') == ('drive', 'DRIVES]')
    assert pave_layer('Tarmack')[0] == 'airport'
    assert pave_layer('ZZZZ') == ('unknown', None)                 # nothing close: unknown, never a guess
    assert pave_layer(None) == ('unknown', None)


def test_numbers_and_units():
    assert num('12') == 12 and num('12 m') == 12
    assert abs(num("40'") - 40 * FT) < 1e-9 and abs(num('40 ft') - 40 * FT) < 1e-9
    assert abs(num('5\'6"') - 5.5 * FT) < 1e-9
    assert num('12;14') == 12 and num('tall') is None and num(None) is None


def test_road_widths_say_where_they_come_from():
    assert road_width({'highway': 'primary', 'width': '18'}, 'road') == (18, 'tagged width')
    w, b = road_width({'highway': 'primary', 'lanes': '4'}, 'road'); assert w == 13.2 and 'lanes' in b
    w, b = road_width({'highway': 'residential'}, 'road'); assert w == 8 and b.startswith('typical')
    assert road_kind({'highway': 'service', 'service': 'alley'}) == 'alley'
    assert road_kind({'highway': 'footway', 'footway': 'sidewalk'}) == 'sidewalk'
    assert road_kind({'highway': 'bus_stop'}) is None


def test_county_fields_become_common_terms():
    b = fc_building({'geometry': None, 'properties': {'OBJECTID': 7, 'Roof_Height': 33.0, 'Base_Elev': 750}})
    assert b['height_ft'] == 33 and b['basis'] == 'measured' and b['base_elev_ft'] == 750
    assert 'height_ft' not in fc_building({'geometry': None, 'properties': {'OBJECTID': 8, 'Roof_Height': 0}})   # 0 is "no height", not a flat roof
    h = hc_building({'geometry': None, 'properties': {'OBJECTID': 1, 'HEIGHT_IN_FEET': None, 'STORYABOVE': 3, 'EST_H_FEET': 22}})
    assert h['storeys'] == 3 and h['basis'] == 'storeys'                    # a counted storey beats the county's estimate
    h = hc_building({'geometry': None, 'properties': {'OBJECTID': 2, 'HEIGHT_IN_FEET': None, 'STORYABOVE': None, 'EST_H_FEET': 22}})
    assert h['basis'] == 'estimated'
    p = hc_parcel({'geometry': None, 'properties': {'PARCELID': '0', 'CLASS': 500, 'ADDRNO': '12', 'ADDRST': 'VINE', 'ADDRSF': 'ST'}})
    assert p['address'] == '12 VINE ST'


def test_height_order_county_then_osm_then_records_then_assumed():
    county = {'parcels': [{'geometry': sq(40, 0, 10), 'id': 'P2', 'floors': 4}], 'edges': [], 'surfaces': [],
              'buildings': [{'geometry': sq(0, 0, 5), 'id': 'c1', 'height_ft': 30, 'basis': 'measured', 'note': 'test'}]}
    osm = [way(1, {'building': 'yes', 'name': 'Inside c1', 'height': '99'}, [(-1, -1), (1, -1), (1, 1), (-1, 1)]),   # same building as c1
           way(2, {'building': 'yes', 'height': '12'}, [(18, -2), (22, -2), (22, 2), (18, 2)]),
           way(3, {'building': 'yes', 'building:levels': '3'}, [(18, 18), (22, 18), (22, 22), (18, 22)]),
           way(4, {'building': 'yes'}, [(38, -2), (42, -2), (42, 2), (38, 2)]),       # inside parcel P2 (4 floors on record)
           way(5, {'building': 'garage'}, [(60, 60), (63, 60), (63, 63), (60, 63)])]
    d = build(county, None, osm, L, ctx())
    by = {b['id']: b for b in d['buildings']}
    assert len(d['buildings']) == 5                                   # OSM's copy of c1 is merged, not doubled
    assert by['c1']['height']['basis'] == 'measured' and abs(by['c1']['height_m'] - 30 * FT) < 0.01 and by['c1']['name'] == 'Inside c1'
    assert by['osm-2']['height']['basis'] == 'tagged' and by['osm-2']['height_m'] == 12
    assert by['osm-3']['height']['basis'] == 'storeys' and by['osm-3']['height_m'] == 3 * STOREY_M
    assert by['osm-4']['height']['basis'] == 'storeys' and by['osm-4']['height_m'] == 4 * STOREY_M and 'P2' in by['osm-4']['height']['note']
    assert by['osm-5']['height']['basis'] == 'assumed' and by['osm-5']['height_m'] == 3.0


def test_real_areas_win_over_estimated_widths():
    road = way(9, {'highway': 'residential', 'name': 'Test St', 'sidewalk': 'both'}, [(-50, 0), (50, 0)])
    est = build({'parcels': [], 'buildings': [], 'edges': [], 'surfaces': []}, None, [road], L, ctx())
    assert est['roads'][0]['ribbon'] is True and len(est['walks']) == 2      # sidewalks derived from the road's tag
    assert all('derived' in w['basis'] for w in est['walks'])
    real = build({'parcels': [], 'buildings': [], 'edges': [], 'surfaces': [{'geometry': sq(0, 0, 4), 'id': 's', 'kind': 'road'},
                                                                              {'geometry': sq(0, 8, 1), 'id': 'w', 'kind': 'sidewalk'}]}, None, [road], L, ctx())
    assert real['roads'][0]['ribbon'] is False and real['walks'] == [] and len(real['surfaces']) == 2


def test_lot_and_local_coordinates():
    lot = {'geometry': sq(0, 0, 10), 'id': 'LOT', 'address': '1 TEST ST', 'acres': 0.1, 'use': 'test', 'floors': None}
    d = build({'parcels': [lot], 'buildings': [], 'edges': [], 'surfaces': []}, lot, [], L, ctx())
    assert d['lot']['id'] == 'LOT' and abs(d['lot']['area_m2'] - 400) < 0.5     # 20 m x 20 m
    assert d['parcels'] == []                                                   # the lot is not listed again as a neighbour
    x, y = L.xy(*L.ll(123.4, -56.7)); assert abs(x - 123.4) < 0.01 and abs(y + 56.7) < 0.01


def test_offset_line_keeps_its_distance_round_a_corner():
    o = offset_line([[0, 0], [10, 0], [10, 10]], 2)          # to the left of an L
    assert o[0] == [0, 2] and o[2] == [8, 10] and abs(o[1][0] - 8) < 1e-6 and abs(o[1][1] - 2) < 1e-6


def test_time_zones():
    assert timezones.for_point({'state': 'OH'}, None)[0] == 'America/New_York'
    assert timezones.for_point({'state': 'AZ'}, None)[0] == 'America/Phoenix'
    assert 'most of the state' in timezones.for_point({'state': 'TX'}, None)[1]
    assert timezones.for_point({'country_code': 'ng'}, None)[0] == 'Africa/Lagos'
    assert timezones.for_point({'country_code': 'br'}, None) == (None, None)   # several zones: unknown, not a guess


if __name__ == '__main__':
    fails = 0
    for k, f in list(globals().items()):
        if k.startswith('test_'):
            try:
                f(); print('PASS', k)
            except AssertionError as e:
                fails += 1; print('FAIL', k, e)
    print('all passed' if not fails else f'{fails} failed'); sys.exit(1 if fails else 0)
