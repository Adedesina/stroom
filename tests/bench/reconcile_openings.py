"""Why each opening measure_tower.py lists as off is off: how much clear wall the reference itself leaves beside it. REF=…, SCRATCH=…"""
import json,math,collections,os
M=json.load(open(os.environ['REF']))['model'];E={e['id']:e for e in M['elements']}; I=.0254
R=json.load(open(os.environ['SCRATCH']+'/tower-rows.json')); C=collections.Counter()
for r in R:
  for miss,i in r['openings_off']:
    o=E[i]; h=o['host']; w=E[h['id']]; s=h.get('seg',0); a,b=w['pts'][s],w['pts'][s+1]; L=math.dist(a,b); e=[(b[j]-a[j])/L for j in(0,1)]
    W=(o.get('w') or {'door36':.914,'door72':1.829}[o['fam']]); lo,hi=o['u']-W/2,o['u']+W/2; left,right=-1e9,1e9
    for x in M['elements']:
        if x['type']!='wall' or x.get('level')!=r['level'] or x['id']==w['id']: continue
        for p,q in zip(x['pts'],x['pts'][1:]):
            for k in range(41):
                m=[p[j]+(q[j]-p[j])*k/40 for j in(0,1)]; al=(m[0]-a[0])*e[0]+(m[1]-a[1])*e[1]; ac=abs(-(m[0]-a[0])*e[1]+(m[1]-a[1])*e[0])
                d=math.dist(p,q) or 1; par=abs(((q[0]-p[0])*e[0]+(q[1]-p[1])*e[1])/d)
                if ac>w['t']/2+.02 or par>.95: continue
                h2=x['t']/2
                if al<o['u']: left=max(left,al+h2)
                else: right=min(right,al-h2)
    left=max(left,0);right=min(right,L); g=(lo-left)/I,(right-hi)/I; kind='overlaps a wall' if min(g)<-.05 else 'under 2 in beside it' if min(g)<2 else '??'; C[kind]+=1
    print(r['level'],i,'off',miss,'| reference clear each side %.1f, %.1f in | stretch %.1f, door %.0f |'%(*g,(right-left)/I,W/I),kind)
print(C)
