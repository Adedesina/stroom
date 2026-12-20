import json
from playwright.sync_api import sync_playwright
import os; D=os.path.dirname(os.path.abspath(__file__))+'/'
R=json.load(open(D+'diagnosis.json'))
def ft(c): v=round(c*6); return f"{v//12}'-{v%12}\""
def walls(f,lv):
    d=json.load(open(D+f+'.diag.json'))
    if lv=='L1': W=d['L1']['walls']; hid=d['L1']['host']['id']
    else:
        W=d['L2']['walls']; hid=d['L2']['up'][0]['wall']
        for o in W.values(): o['T']=o['thick']/6
    return W,hid
def plan(W,hid,a0,a1,arches,hi,k,depth=7,title=''):
    H=W[hid]; x0=H['x1']; y=H['y1']; hT=H['thick']/6; out=5      # interior is -y (the building runs from y 74 to 344), street +y
    w=(a1-a0)*k; h=(depth+out)*k
    X=lambda c:(c-a0)*k; Y=lambda yy:(depth+(yy-y))*k
    s=[f'<svg viewBox="0 0 {w:.0f} {h:.0f}" style="width:100%;background:#fff;display:block">']
    s.append(f'<rect x="0" y="0" width="{w}" height="{Y(y-hT/2):.1f}" fill="#f6f4ef"/><rect x="0" y="{Y(y+hT/2):.1f}" width="{w}" height="{h}" fill="#eef3ea"/>')
    s.append(f'<rect x="0" y="{Y(y-hT/2):.1f}" width="{w}" height="{hT*k}" fill="#bdb9b0"/>')
    for oid,o in W.items():
        if o is H or o['x1']!=o['x2']: continue
        c=o['x1']-x0
        if not (a0-o['T']<c<a1+o['T']): continue
        if min(abs(o['y1']-y),abs(o['y2']-y))>hT/2+.01: continue
        ya,yb=sorted([Y(o['y1']),Y(o['y2'])]); ya=max(ya,0); yb=min(yb,h)
        bl=oid in hi
        s.append(f'<rect x="{X(c-o["T"]/2):.1f}" y="{ya:.1f}" width="{o["T"]*k:.1f}" height="{yb-ya:.1f}" fill="{"#e9a79c" if bl else "#d6d2ca"}" stroke="{"#c8402f" if bl else "#8a867e"}" stroke-width="1.2"/>')
        s.append(f'<line x1="{X(c):.1f}" y1="{ya:.1f}" x2="{X(c):.1f}" y2="{yb:.1f}" stroke="{"#7a1d10" if bl else "#666"}" stroke-dasharray="4 3" stroke-width="1.2"/>')
    for (s0,s1,cut) in arches:
        yy=Y(y-hT/2)
        if cut: s.append(f'<rect x="{X(s0):.1f}" y="{yy:.1f}" width="{(s1-s0)*k:.1f}" height="{hT*k}" fill="#cfe0f5" stroke="#3b7dd8" stroke-width="1.5"/>')
        else: s.append(f'<rect x="{X(s0):.1f}" y="{yy:.1f}" width="{(s1-s0)*k:.1f}" height="{hT*k}" fill="url(#hx)" stroke="#c8402f" stroke-width="1.8" stroke-dasharray="5 3"/>')
    s.append(f'<text x="4" y="12" font-size="11" font-family="Helvetica" fill="#888">inside</text><text x="4" y="{h-4:.0f}" font-size="11" font-family="Helvetica" fill="#7a9a6a">street</text>')
    s.append('</svg>'); return ''.join(s)
HX='<svg width="0" height="0" style="position:absolute"><defs><pattern id="hx" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#c8402f" stroke-width="2"/></pattern></defs></svg>'
css='<style>body{margin:16px;font:14px Helvetica,Arial;color:#222;background:#fff;width:1180px}h2{font-size:20px;margin:18px 0 4px}.g{display:flex;flex-wrap:wrap;gap:12px}.c{border:1px solid #ddd;padding:8px;width:362px;box-sizing:border-box}.c b{font-size:15px}.k{font-size:13px;color:#444;margin-top:4px;line-height:1.35}.key span{display:inline-block;width:14px;height:10px;vertical-align:middle;margin:0 4px 0 12px}</style>'
key=HX+'<div class=key>Plan: inside above, street below.<span style="background:#cfe0f5;border:1px solid #3b7dd8"></span>arch cut<span style="background:repeating-linear-gradient(45deg,#c8402f 0 2px,#fff 2px 5px);border:1px dashed #c8402f"></span>arch not cut<span style="background:#e9a79c;border:1px solid #c8402f"></span>what stops it<span style="background:#d6d2ca;border:1px solid #8a867e"></span>other walls. Dashed line: a wall\'s centre line. The engine refuses an arch when a centre line falls inside it.</div>'
# overview
A=css+'<h2>Sediment front wall, 135 ft, plan: why 10 arches fit and 8 do not</h2>'+key
for f,lv,lab in (('hotel-piers','L1','Before, 10 arches (hotel with piers, Level 1): every arch sits in a bay between piers'),('hotel-piers-after','L1','After, 8 arches, Level 1: the 17-ft rhythm lands on the 13½-ft pier rhythm'),('hotel-piers-after','L2','After, 8 arches, Level 2: the same, against the Level 2 piers'),('hotel-nopiers-after','L1','Hotel without piers, 8 arches, Level 1: only the two long partitions stop it')):
    W,hid=walls(f,lv); arch=[(o['s0'],o['s1'],o['engine_cut']) for o in R[f] if o['level']==lv]
    A+=f'<p style="margin:12px 0 2px"><b>{lab}</b></p>'+plan(W,hid,-2,272,arch,{b['id'] for o in R[f] if o['level']==lv for b in o['blockers']},4.25,depth=6)
P=css+'<h2>Each arch that is not cut, and what is in it</h2>'+key
for f,lv,lab in (('hotel-piers-after','L1','Hotel with piers, Level 1'),('hotel-piers-after','L2','Hotel with piers, Level 2'),('hotel-nopiers-after','L1','Hotel without piers, Level 1')):
    P+=f'<h2 style="font-size:17px">{lab}</h2><div class=g>'; W,hid=walls(f,lv)
    for o in R[f]:
        if o['level']!=lv or o['engine_cut']: continue
        t=[]
        for b in o['blockers']:
            if b['kind']=='pier': t.append(f"pier <b>{b['id']}</b>, 3 ft wide, standing 2 ft out to the street: its centre is <b>{b['centre_in_by_in']:g} in</b> inside the arch, and {b['overlap_in']:g} of its 36 in stand in the opening")
            else: t.append(f"partition <b>{b['id']}</b>, {b['len']//12} ft long, {b['thick']} in thick, meets the front wall {b['centre_in_by_in']:g} in inside the arch")
        P+=f'<div class=c><b>Arch {o["arch"][-1]}</b> &nbsp;{ft(o["s0"])} to {ft(o["s1"])} from the corner'+plan(W,hid,o['s0']-6,o['s1']+6,[(o['s0'],o['s1'],False)],{b['id'] for b in o['blockers']},10,depth=6)+'<div class=k>'+'<br>'.join(t)+'</div></div>'
    P+='</div>'
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True)
    for n,h in (('overview',A),('each',P)):
        open(D+n+'.html','w').write('<!doctype html><meta charset=utf-8>'+h); pg=b.new_page(viewport={'width':1220,'height':700}); pg.goto('file://'+D+n+'.html'); pg.wait_for_timeout(300); pg.screenshot(path=D+n+'.png',full_page=True)
    b.close()
