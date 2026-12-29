"""Dev server (LIVE=1 adds the security headers of vercel.json, so the page runs under the same rules as the live site): static files with caching turned off, so edits show on reload, plus /api/* (the same code
Vercel runs, api/*.py), with answers kept in memory so repeated lookups are instant."""
import http.server, json, os, sys, tempfile, importlib.util

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
APIS = {}
for _n in ('site', 'parcels', 'geocode', 'tile', 'heights', 'drawing'):
    _spec = importlib.util.spec_from_file_location(f'api_{_n}', os.path.join(ROOT, 'api', f'{_n}.py'))
    APIS[_n] = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(APIS[_n])
CACHE = {}
os.environ.setdefault('STROOM_DRAWINGS', os.path.join(tempfile.gettempdir(), 'stroom-drawings'))      # drawings sent by link, on this machine only
HEADERS = [(h['key'], h['value']) for h in json.load(open(os.path.join(ROOT, 'vercel.json')))['headers'][0]['headers']] if os.environ.get('LIVE') else []


class NoCache(APIS['drawing'].Answer, http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        for k, v in HEADERS:
            self.send_header(k, v)
        super().end_headers()

    def do_GET(self):
        name = self.path.partition('?')[0][len('/api/'):] if self.path.startswith('/api/') else None
        if name == 'drawing':
            return self.answer(APIS[name].respond(self.path.partition('?')[2]))
        if name in APIS:
            q = self.path.partition('?')[2]
            if (name, q) not in CACHE or CACHE[(name, q)][0] != 200:
                CACHE[(name, q)] = APIS[name].respond(q)
            r = CACHE[(name, q)]
            status, body = r[0], r[1]
            self.send_response(status)
            self.send_header('Content-Type', r[3] if len(r) > 3 else 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):
        return self.take() if self.path == '/api/drawing' else self.send_error(404)


if __name__ == "__main__":
    os.chdir(ROOT)
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8795
    http.server.ThreadingHTTPServer(("127.0.0.1", port), NoCache).serve_forever()
