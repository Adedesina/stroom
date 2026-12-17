"""GET /api/tile?z=&x=&y= -> an OpenStreetMap map tile (the page may only load from its own origin).

OpenStreetMap's tile policy: identify the app, keep tiles cached (here 7 days at the edge), no bulk downloading, and
show "(c) OpenStreetMap contributors" on the map. Fine for light use; heavy use needs a paid tile provider."""
import json, os, sys
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import urllib.request  # noqa: E402

UA = 'Stroom lot picker (https://stroom.astudios.dev)'


def respond(query):
    qs = parse_qs(query)
    try:
        z, x, y = (int((qs.get(k) or [''])[0]) for k in 'zxy')
    except ValueError:
        return 400, b'bad tile', 0, 'text/plain'
    if not (2 <= z <= 19 and 0 <= x < 2 ** z and 0 <= y < 2 ** z):
        return 400, b'bad tile', 0, 'text/plain'
    req = urllib.request.Request(f'https://tile.openstreetmap.org/{z}/{x}/{y}.png', headers={'User-Agent': UA})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return 200, r.read(), 604800, 'image/png'
    except Exception as e:
        return 502, str(e)[:120].encode(), 0, 'text/plain'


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
