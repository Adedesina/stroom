"""Forty openings with two outlines in curved walls (made from a fixed seed), written to IFC by the app and read back by another program.
The wall's volume must be the app's own, to 0.02 percent, in both of IfcOpenShell's engines (OpenCascade and CGAL).

  write:  <python with playwright>    tests/ifc/shaped_cuts.py write OUT
  read:   <python with ifcopenshell>  tests/ifc/shaped_cuts.py read OUT [opencascade|cgal] [from-to]

Found with it (21 Dec 2026): cutting a piece at one fold after another piled up slivers (22,802 triangles where 1,422 do), and OpenCascade often lost the cut when it was left to make it, so such walls go out already cut."""
import json, subprocess, sys, time
from pathlib import Path
ROOT, OUT = Path(__file__).resolve().parents[2], Path(sys.argv[2])

def write():
    from playwright.sync_api import sync_playwright
    OUT.mkdir(parents=True, exist_ok=True); PORT = '8968'
    import random; R_=random.Random(7); SC=[]
    for i in range(40):
        sh=[None,{'k':'arch','rise':30},{'k':'free','v':[{'id':'1','p':[0,0]},{'id':'2','p':[1,.1]},{'id':'3','p':[.4,1]}]}][i%3]; w=R_.randint(10,24); T=R_.choice([12,24,36]); q=lambda:R_.randint(3,40)
        SC.append((f's{i}',[{'t':'addWall','id':'w','x1':0,'y1':60,'x2':120,'y2':60,'thick':T,'height':228,'bulge':R_.choice([-1,1])*R_.randint(6,40)},{'t':'addWin','id':'c1','wall':'w','s':R_.randint(30,60),'width':w,'sill':45,'head':150,'deep':T*R_.choice([.25,.5,.75]),**({'shape':sh} if sh else {}),'outs':[{'id':'a','d':R_.choice([0,T]),'l':q(),'r':q(),'b':q(),'t':q(),**({'shape':{'k':'free','v':[{'id':'1','p':[0,0]},{'id':'2','p':[1,.1]},{'id':'3','p':[.35,1]}]},'l':w*3+20,'r':w*3+20,'t':60,'b':40} if i%4==3 else {})}]},{'t':'addWin','id':'c2','wall':'w','s':3,'width':8,'sill':30,'head':90,'shape':{'k':'arch','rise':20},'fill':'none'}]))
    s=subprocess.Popen([sys.executable,'tools/serve.py',PORT],cwd=ROOT,stdout=-3,stderr=-3); time.sleep(1)
    try:
        with sync_playwright() as p:
            b=p.chromium.launch(channel='chrome',headless=True); g=b.new_page(viewport={'width':1440,'height':900}); g.on('pageerror',lambda e:print('PAGE',str(e)[:600]))
            for name,o in SC:
                g.goto(f'http://127.0.0.1:{PORT}/'); g.wait_for_function('window.__rg&&window.__rg.A',timeout=6000)
                r=g.evaluate('''async ops=>{ __rg.project.compartments["unit-1"].height=240; for(const id of Object.keys(__rg.state.walls)) __rg.commit({t:'delWall',id}); __rg.commit({t:"batch",ops,label:"x"}); __rg.recompute();
                  const I=await import('/src/ifc.js'),M=await import('/src/prisms.js'),L=await import('/src/loft.js'),W=await import('/src/walls.js'); const plan=I.ifcPlan({state:__rg.state,A:__rg.A,level:{id:'a',name:'L1',height:240,slab:12,over:12,elev:0},uid:'t'}); 
                  const vol={}; for(const p of M.wallPrisms(__rg.A.geo,false,228)){ const v=p.mesh?Math.abs(L.volume({v:p.mesh.v.map(q=>[q[0]/2,q[1]/2,q[2]]),t:p.mesh.t})):p.slices?p.slices.reduce((a,s)=>a+Math.abs(W.ringArea(s.ring))/4*((s.z[1]+s.z[3])-(s.z[0]+s.z[2]))/2,0):Math.abs(p.rings.reduce((a,r)=>a+W.ringArea(r),0))/4*(p.y1-p.y0); const k=p.part==='glass'||p.part==='mull'?p.id+':fill':p.part==='body'?p.id:'walls'; vol[k]=(vol[k]||0)+v; }
                  return {why:__rg.A.wins.concat(__rg.A.solids).map(w=>[w.id,w.valid,w.form&&w.form.why]), text:await I.writeIFC(plan,{name:'t'}), vol, say:[plan.inFile,plan.simpler,plan.out].map(l=>l.map(q=>q.n+' '+q.what))}; }''',o)
                (OUT/f'{name}.ifc').write_text(r.pop('text')); (OUT/f'{name}.json').write_text(json.dumps(r))
    finally: s.terminate()

def read():
    import ifcopenshell, ifcopenshell.geom as G, numpy as np
    lib = sys.argv[3] if len(sys.argv) > 3 else 'opencascade'; a, b = map(int, (sys.argv[4] if len(sys.argv) > 4 else '0-40').split('-')); st = G.settings(); bad, n, gap = [], 0, 0
    def vol(s): v, f = np.array(s.verts).reshape(-1, 3), np.array(s.faces).reshape(-1, 3); return float(np.einsum('ij,ij->i', v[f][:, 0], np.cross(v[f][:, 1], v[f][:, 2])).sum() / 6 * 35.3147)
    for i in range(a, b):
        J = json.loads((OUT / f's{i}.json').read_text()); m = ifcopenshell.open(str(OUT / f's{i}.ifc')); app = J['vol']['walls']
        if any(not w[1] or w[2] for w in J['why']): bad.append((i, 'refused by the app', J['why'])); continue
        try: v = vol(G.create_shape(st, m.by_type('IfcWall')[0], geometry_library=lib).geometry)
        except Exception as e: bad.append((i, str(e)[:80])); continue
        n += 1; gap = max(gap, abs(v - app) / app)
        if abs(v - app) > app * .0002 or len(m.by_type('IfcRelVoidsElement')) != 2 or not m.by_type('IfcRelFillsElement'): bad.append((i, round(v, 2), round(app, 2)))
    print(lib, f'{a}-{b}: read {n}, wrong {len(bad)}, largest gap {gap * 100:.4f} percent'); [print('  ', q) for q in bad]; sys.exit(1 if bad else 0)

{'write': write, 'read': read}[sys.argv[1]]()
