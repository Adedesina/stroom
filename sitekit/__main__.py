"""python -m sitekit "1972 N High St, Columbus, OH 43201" [--radius 120] [--save site.json]"""
import argparse, json
from . import lookup

ap = argparse.ArgumentParser()
ap.add_argument('q'); ap.add_argument('--radius', type=int, default=120); ap.add_argument('--save')
a = ap.parse_args()
s = lookup(a.q, a.radius)
print(json.dumps({k: s[k] for k in ('query', 'summary', 'warnings')}, indent=1))
if s['lot']:
    print('lot', s['lot']['id'], s['lot']['address'], s['lot']['area_m2'], 'm2', s['lot']['use'])
if a.save:
    json.dump(s, open(a.save, 'w'), separators=(',', ':'))
    print('saved', a.save)
