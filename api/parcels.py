"""GET /api/parcels?bbox=<south,west,north,east> -> the parcels in a box, for the lot picker's map (light records).
GET /api/parcels?coverage=1 -> the places that have public parcel data."""
import json, os, sys
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sitekit import area            # noqa: E402
from sitekit.net import SourceError  # noqa: E402


def respond(query):
    qs = parse_qs(query)
    if qs.get('coverage'):
        return 200, json.dumps({'coverage': area.coverage()}).encode(), 86400
    try:
        s, w, n, e = (float(x) for x in (qs.get('bbox') or [''])[0].split(','))
    except ValueError:
        return 400, json.dumps({'error': 'bbox=south,west,north,east'}).encode(), 0
    try:
        return 200, json.dumps(area.parcels((s, w, n, e)), separators=(',', ':')).encode(), 3600
    except SourceError as ex:
        return 502, json.dumps({'error': f'The county parcel service did not answer: {ex}'}).encode(), 0


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        r = respond(urlparse(self.path).query)
        status, body, cache = r[:3]
        ctype = r[3] if len(r) > 3 else 'application/json; charset=utf-8'
        self.send_response(status)
        self.send_header('Content-Type', ctype)
        self.send_header('Cache-Control', f'public, max-age={min(cache, 86400)}, s-maxage={cache}' if cache else 'no-store')
        self.end_headers()
        self.wfile.write(body)
