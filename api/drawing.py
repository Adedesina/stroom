"""/api/drawing: a drawing on its way from one device to another (2026-12-29).

    POST  <the locked drawing>   -> {"id": "..."}
    GET   ?id=...                -> the locked drawing

The browser locks the drawing before it is sent and puts the key only in the link, after the #, which browsers never
send. So what is kept here cannot be read here. A drawing is written once and never changed: a link opens a copy.

Kept in Vercel Blob when the site has a store (its keys are then in the environment). On the dev server, in the folder
STROOM_DRAWINGS. With neither, it says so: 503.
"""
import json, os, re, secrets
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

MAGIC = b'STRM1'
MOST = 3_000_000                       # bytes, locked and packed. A four-level house with a site is about 20,000. Vercel itself takes 4.5 MB at most (recalled, to verify)
ID = re.compile(r'[A-Za-z0-9_-]{12}')
RAW = 'application/octet-stream'


def say(status, text):
    return status, json.dumps({'error': text}).encode(), 0


class Folder:
    def __init__(self, path):
        self.path = path

    def put(self, i, body):
        os.makedirs(self.path, exist_ok=True)
        with open(os.path.join(self.path, i), 'xb') as f:
            f.write(body)

    def get(self, i):
        try:
            with open(os.path.join(self.path, i), 'rb') as f:
                return f.read()
        except FileNotFoundError:
            return None


class Blob:
    def put(self, i, body):
        from vercel.blob import sync
        sync.put_blob(f'drawings/{i}', body, access='private', content_type=RAW)

    def get(self, i):
        from vercel.blob import sync
        from vercel.blob.errors import BlobNotFoundError
        try:
            return sync.get_blob(f'drawings/{i}', access='private').body
        except BlobNotFoundError:
            return None


def place():
    if os.environ.get('BLOB_READ_WRITE_TOKEN') or os.environ.get('BLOB_STORE_ID'):
        return Blob()
    return Folder(os.environ['STROOM_DRAWINGS']) if os.environ.get('STROOM_DRAWINGS') else None


def respond(query):
    i = (parse_qs(query).get('id') or [''])[0]
    if not ID.fullmatch(i):
        return say(400, 'no such link')
    p = place()
    if not p:
        return say(503, 'links are not switched on')
    try:
        body = p.get(i)
    except Exception:
        return say(502, 'the store did not answer')
    return say(404, 'no such drawing') if body is None else (200, body, 0, RAW)


def accept(body, origin, host):
    """origin and host: only Stroom's own pages put a drawing here."""
    if urlparse(origin or '').netloc != host:
        return say(403, 'not from here')
    if len(body) > MOST:
        return say(413, 'too big')
    if not body.startswith(MAGIC) or len(body) < 40:
        return say(400, 'not a drawing')
    p = place()
    if not p:
        return say(503, 'links are not switched on')
    i = secrets.token_urlsafe(9)
    try:
        p.put(i, body)
    except Exception:
        return say(502, 'the store did not answer')
    return 200, json.dumps({'id': i}).encode(), 0


class Answer:
    """what do_GET and do_POST have in common, for the dev server too"""
    def answer(self, r):
        self.send_response(r[0])
        self.send_header('Content-Type', r[3] if len(r) > 3 else 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(r[1])))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(r[1])

    def take(self):
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            n = 0
        if n > MOST:
            self.close_connection = True
            left = min(n, 4 * MOST)                 # read it out, or the browser sees a broken line and not the answer
            while left > 0 and (got := len(self.rfile.read(min(left, 65536)))):
                left -= got
            return self.answer(say(413, 'too big'))
        self.answer(accept(self.rfile.read(max(0, n)), self.headers.get('Origin'), self.headers.get('Host')))


def known(headers):
    """on Vercel the store's pass comes with each request, in its headers; its library looks for it there"""
    if os.environ.get('BLOB_STORE_ID'):
        from vercel.headers import set_headers
        set_headers(headers)


class handler(Answer, BaseHTTPRequestHandler):
    def do_GET(self):
        known(self.headers)
        self.answer(respond(urlparse(self.path).query))

    def do_POST(self):
        known(self.headers)
        self.take()
