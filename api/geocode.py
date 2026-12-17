"""GET /api/geocode?q=<text> -> up to six places that match, best first, so the person picks (nothing is guessed)."""
import json, os, sys
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sitekit.geocode import candidates  # noqa: E402
from sitekit.sources import source_at    # noqa: E402
from sitekit.net import SourceError      # noqa: E402


def respond(query):
    q = (parse_qs(query).get('q') or [''])[0].strip()[:200]
    if len(q) < 3:
        return 200, b'{"candidates":[]}', 0
    try:
        out = candidates(q, n=10)
    except SourceError as e:
        return 502, json.dumps({'error': f'The geocoders did not answer: {e}'}).encode(), 0
    for c in out:
        s = source_at(c['lat'], c['lon'])
        c['parcels'] = s.NAME if s else None
    out = sorted(out, key=lambda c: c['parcels'] is None)[:6]     # places with lots on the map first, otherwise as ranked
    return 200, json.dumps({'candidates': out}).encode(), 86400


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
