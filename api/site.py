"""GET /api/site?q=<address | parcel ID | lat, lon>&r=<radius m> -> the site in the Stroom site format (stroom.site/1).

Runs as a Vercel Python function; tools/serve.py calls the same code locally. The browser never talks to the
county or OpenStreetMap directly (the page's CSP allows only its own origin), so this is the one way out."""
import json, os, sys
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sitekit import lookup, LookupError_   # noqa: E402
from sitekit.net import SourceError        # noqa: E402


def respond(query):
    """(status, body bytes, cache seconds) for a query string."""
    qs = parse_qs(query)
    q = (qs.get('q') or [''])[0][:200]
    try:
        r = int(qs['r'][0]) if qs.get('r') else None
    except ValueError:
        r = None
    try:
        src = (qs.get('src') or [''])[0][:40] or None
        return 200, json.dumps(lookup(q, r, src), separators=(',', ':')).encode(), 86400
    except LookupError_ as e:
        return 404, json.dumps({'error': str(e)}).encode(), 0
    except SourceError as e:
        return 502, json.dumps({'error': f'A data source did not answer: {e}'}).encode(), 0


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        status, body, cache = respond(urlparse(self.path).query)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', f'public, max-age=0, s-maxage={cache}' if cache else 'no-store')
        self.end_headers()
        self.wfile.write(body)
