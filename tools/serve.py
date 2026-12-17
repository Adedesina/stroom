"""Dev server: static files with caching turned off, so edits show on reload, plus /api/site (the same code
Vercel runs, api/site.py), with answers kept in memory so repeated lookups are instant."""
import http.server, os, sys, importlib.util

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
_spec = importlib.util.spec_from_file_location('api_site', os.path.join(ROOT, 'api', 'site.py'))
api_site = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(api_site)
CACHE = {}


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.path.startswith('/api/site'):
            q = self.path.partition('?')[2]
            if q not in CACHE or CACHE[q][0] != 200:
                CACHE[q] = api_site.respond(q)
            status, body, _ = CACHE[q]
            self.send_response(status)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


if __name__ == "__main__":
    os.chdir(ROOT)
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8795
    http.server.ThreadingHTTPServer(("127.0.0.1", port), NoCache).serve_forever()
