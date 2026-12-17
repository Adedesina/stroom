"""ArcGIS REST helpers shared by the county adapters: a query in WGS84 GeoJSON, an envelope, and paging past a
service's record limit (a dense city block can hold more parcels than one answer)."""
from ..net import get_json


def env(bbox):
    s, w, n, e = bbox
    return {'geometry': f'{w},{s},{e},{n}', 'geometryType': 'esriGeometryEnvelope', 'spatialRel': 'esriSpatialRelIntersects'}


def query(layer, params, timeout=25, pages=1, page_size=None):
    base = {'f': 'geojson', 'outSR': 4326, 'inSR': 4326, 'returnGeometry': 'true', 'geometryPrecision': 7}
    base.update(params)
    out = []
    for i in range(pages):
        p = dict(base)
        if pages > 1 and page_size:
            p.update(resultOffset=i * page_size, resultRecordCount=page_size)
        d = get_json(layer + '/query', p, timeout=timeout, retries=1)
        feats = d.get('features', [])
        out += feats
        more = d.get('exceededTransferLimit') or (d.get('properties') or {}).get('exceededTransferLimit')
        if pages == 1 or not feats or (not more and (not page_size or len(feats) < page_size)):
            break
    return out
