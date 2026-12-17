"""HTTP for the site lookup: standard library only (it also runs as a Vercel Python function)."""
import json, time, urllib.parse, urllib.request

UA = 'Stroom site lookup (https://stroom.astudios.dev)'


class SourceError(Exception):
    pass


def get_json(url, params=None, timeout=20, retries=1, data=None):
    if params:
        url = url + ('&' if '?' in url else '?') + urllib.parse.urlencode(params)
    last = None
    for attempt in range(retries + 1):
        try:
            body = urllib.parse.urlencode(data).encode() if data is not None else None
            req = urllib.request.Request(url, data=body, headers={'User-Agent': UA, 'Accept': 'application/json'})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                text = r.read().decode('utf-8')
            out = json.loads(text)
            if isinstance(out, dict) and out.get('error'):
                raise SourceError(str(out['error'])[:200])
            return out
        except Exception as e:     # network, HTTP or a non-JSON answer (Overpass answers errors as HTML)
            last = e
            if attempt < retries:
                time.sleep(1.5)
    raise SourceError(f'{type(last).__name__}: {str(last)[:200]}')
