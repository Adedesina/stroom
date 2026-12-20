import json
import os; D=os.path.dirname(os.path.abspath(__file__))+'/'
def ft(c): v=c*6; return f"{int(v//12)}'-{round(v%12)}\""
res={}
for f in ('hotel-piers-after','hotel-nopiers-after','hotel-piers'):
    d=json.load(open(D+f+'.diag.json')); L1=d['L1']; h=L1['host']; hT=L1['hostT']
    levels=[('L1',L1['walls'],{a['id']:a['cut'] for a in L1['arches']},{a['id']:(a['s0'],a['s1']) for a in L1['arches']},h['id'])]
    if 'L2' in d:
        W2=d['L2']['walls']; host2=d['L2']['up'][0]['wall'] if d['L2']['up'] else None
        for o in W2.values(): o['T']=o['thick']/6
        levels.append(('L2',W2,{u['id'].split(':')[1]:u['cut'] for u in d['L2']['up']},{u['id'].split(':')[1]:(u['s0'],u['s1']) for u in d['L2']['up']},host2))
    out=[]
    for lv,W,eng,span,hid in levels:
        H=W[hid]; y=H['y1']; x0=H['x1']
        meet=[]
        for k,o in W.items():
            if k==hid: continue
            for (x,yy),(ox,oy) in (((o['x1'],o['y1']),(o['x2'],o['y2'])),((o['x2'],o['y2']),(o['x1'],o['y1']))):
                if abs(yy-y)<=hT/2+0.01 and x0<=x<=H['x2'] and ox==x:
                    meet.append(dict(id=k,c=x-x0,T=o['T'],len=round(abs(oy-yy)*6),kind=('pier' if abs(oy-yy)*6<=36 and o['T']*6>=24 else 'partition'),thick=o['thick'],x=x,y1=yy,y2=oy))
        for aid in sorted(span,key=lambda a:span[a][0]):
            s0,s1=span[aid]; bl=[]; graze=[]
            for m in meet:
                b0,b1=m['c']-m['T']/2,m['c']+m['T']/2; ov=max(0,min(s1,b1)-max(s0,b0))
                if s0+1e-6<m['c']<s1-1e-6: bl.append(dict(m,overlap_in=round(ov*6,1),centre_in_by_in=round(min(m['c']-s0,s1-m['c'])*6,1)))
                elif ov>1e-6: graze.append(dict(m,overlap_in=round(ov*6,1)))
            pred=not bl and s0>=-1e-6 and s1<=H['x2']-x0+1e-6
            out.append(dict(level=lv,arch=aid,s0=s0,s1=s1,engine_cut=eng[aid],rule_says=pred,agree=pred==eng[aid],blockers=bl,partly_in_but_allowed=graze))
    res[f]=out
json.dump(res,open(D+'diagnosis.json','w'),indent=1)
for f,out in res.items():
    print('==',f, 'rule agrees with engine on', sum(o['agree'] for o in out),'of',len(out))
    for o in out:
        print(f"  {o['level']} {o['arch'][-2:]} {ft(o['s0'])}..{ft(o['s1'])} {'cut' if o['engine_cut'] else 'NOT CUT'}", [(b['id'],b['kind'],f"{b['len']}x{b['thick']}in", f"body {b['overlap_in']}in in hole", f"centre {b['centre_in_by_in']}in inside") for b in o['blockers']], ('GRAZE '+str([(g['id'],g['kind'],g['overlap_in']) for g in o['partly_in_but_allowed']])) if o['partly_in_but_allowed'] else '')
