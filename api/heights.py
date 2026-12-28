"""GET /api/heights?lat=&lon=&r=&n= -> how high the ground lies on a square around a point: n by n heights in metres (NAVD88), the first row the northernmost.

From the US Geological Survey's 3D Elevation Program: bare ground measured from the air, on a 1 m grid where that was flown and a coarser one elsewhere. Public domain, no key.
It is not a land surveyor's plan. Outside the United States there is none, and that is said."""
import json, os, struct, sys, time, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sitekit.geo import Local  # noqa: E402
from sitekit.net import UA     # noqa: E402

URL = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'


def respond(query):
    qs = parse_qs(query)
    try:
        lat, lon, r = (float((qs.get(k) or [''])[0]) for k in ('lat', 'lon', 'r'))
        n = int((qs.get('n') or ['48'])[0])
    except ValueError:
        return 400, b'{"error":"Say where: lat, lon and r"}', 0
    if not (-90 < lat < 90 and -180 <= lon <= 180 and 5 <= r <= 300 and 2 <= n <= 96):
        return 400, b'{"error":"Say where: lat, lon and r"}', 0
    s, w, e_n, e = Local(lat, lon).bbox(r)
    q = {'bbox': f'{w},{s},{e},{e_n}', 'bboxSR': 4326, 'imageSR': 4326, 'size': f'{n},{n}', 'format': 'bsq', 'pixelType': 'F32', 'interpolation': 'RSP_BilinearInterpolation', 'f': 'image'}
    z, end = None, time.time() + 50
    while z is None and time.time() < end - 4:      # it takes up to 20 seconds, and drops a request now and then
        try:
            with urllib.request.urlopen(urllib.request.Request(f'{URL}?{urllib.parse.urlencode(q)}', headers={'User-Agent': UA}), timeout=end - time.time()) as a:
                body = a.read(4 * n * n + 65536)
            if len(body) >= 4 * n * n:
                z = struct.unpack(f'<{n * n}f', body[:4 * n * n])
                break
        except Exception:
            time.sleep(1.5)
    if z is None:
        return 502, b'{"error":"The US Geological Survey did not answer. Try again in a minute."}', 0
    if any(not (-500 < v < 9000) for v in z) or max(z) == min(z) == 0:
        return 404, b'{"error":"There are no measured heights for this place: they cover the United States only."}', 0
    return 200, json.dumps({'n': n, 'r': r, 'z': [round(v, 3) for v in z], 'source': 'USGS 3D Elevation Program'}).encode(), 604800


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        status, body, cache = respond(urlparse(self.path).query)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', f'public, max-age={min(cache, 86400)}, s-maxage={cache}' if cache else 'no-store')
        self.end_headers()
        self.wfile.write(body)
