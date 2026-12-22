"""LABELLED TEST, not a real site: a wavy 14-storey tower from a picture, built by edits, not by hand. It times 3D and one edit.
Run: ~/.venvs/stroom-e2e/bin/python tests/bench/tower_wavy.py T D     (N=4 for four storeys, SHOTS=folder for pictures)"""
import json, math, os, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'studio'))
import run as R
R.TESTS.clear()
N=int(os.environ.get('N', '14'))
def loop(cx,cy,rx,ry,amp,ph,n=16):
    P=[]
    for i in range(n):
        t=2*math.pi*i/n; c,s=math.cos(t),math.sin(t); k=(abs(c)**4+abs(s)**4)**-.25      # a soft rectangle, waved
        w=1+amp*math.sin(3*t+ph); P.append([round(cx+rx*k*c*w,3),round(cy+ry*k*s*w,3)])
    return P
def closed(id,P,**k): return {'t':'addWall','id':id,'x1':P[0][0],'y1':P[0][1],'x2':P[0][0],'y2':P[0][1],'via':P[1:],**k}
def ops(i):
    e=loop(80,60,76 if i%2 else 68,56 if i%2 else 50,.05,i*.55); g=loop(80,60,58,40,.03,i*.55)
    F=[{'t':'addFurn','id':f't{i}{j}','type':'block','sym':'tree_round','x':x,'y':y,'rot':0} for j,(x,y) in enumerate([(12,40),(126,96)])]
    return [closed(f'g{i}',e,kind='guard',height=42,thick=2),closed(f'c{i}',g,kind='curtain',thick=6)]+F
@R.test('T','LABELLED TEST: benchmark tower from a picture, not a real site')
def _(a):
    a.reset(ops=None); a.p.set_default_timeout(45000); t=time.time()
    for i in range(N):
        a.ev('''([i,o])=>{ if(i) __rg.lv.addLevel(__rg.project,[],'New level'); __rg.recompute(); __rg.commit({t:'batch',ops:o,label:'floor'}); __rg.recompute(); return 0}''',[i,ops(i)])
    build=time.time()-t; a.ev('(__rg.fit(),0)'); a.w(600); a.shot('plan'); t=time.time(); a.key('3'); a.w(300); a.ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0))))'); three=time.time()-t; a.w(1500); t=time.time(); a.shot('3d'); print('shot',round(time.time()-t,1),'3d up',round(three,1),'build',round(build,1),flush=True)
    info=a.ev('''()=>({levels:__rg.project.levelOrder.length, checks:__rg.A.checks.map(c=>c.msg||c.say).slice(0,8), walls:Object.values(__rg.state.walls).map(w=>w.kind)})''')
    # how long one edit takes with the whole tower up
    a.key('1'); a.w(800); a.shot('plan2')
    ed=a.ev('''()=>{const id=Object.keys(__rg.state.walls)[0],t=performance.now(); for(let k=0;k<2;k++){__rg.commit({t:'editWall',id,set:{height:42+k}});__rg.recompute();} return (performance.now()-t)/2}''')
    return True, f'build {build:.1f}s 3d {three:.1f}s edit {ed:.0f}ms {json.dumps(info)}'
@R.test('D','LABELLED TEST: a door in 3D')
def _(a):
    a.reset(R.ROOM+[{'t':'addDoor','id':'d','wall':'s','s':16,'width':6,'swing':1,'hinge':0},{'t':'addWin','id':'g','wall':'s','s':28,'width':8,'sill':30,'head':84}]); a.key('3'); a.w(2600); a.shot('door'); return True,''
R.main()
