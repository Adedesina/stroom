"""Makes lab/scene/rec-centre.json: the second drawing the studio is tested on."""
import json, math
W={};D={};F={};n=[0]
def uid(p): n[0]+=1; return f'{p}rec{n[0]}'
def wall(a,b,t=4.75,**k): i=uid('w'); W[i]={'id':i,'x1':a[0],'y1':a[1],'x2':b[0],'y2':b[1],'thick':t,**k}; return i
def door(w,s,width=6,swing=1,hinge=0): i=uid('d'); D[i]={'id':i,'wall':w,'s':s,'width':width,'swing':swing,'hinge':hinge}
def furn(t,x,y,rot,w,d): i=uid('f'); F[i]={'id':i,'type':t,'x':x,'y':y,'rot':rot,'w':w,'d':d}
# the mass of benchmark 2: three straight sides and one arc along the ramp (half feet)
B=[(0,0),(500,0),(420,400),(180,400)]
top=wall(B[0],B[1],12); right=wall(B[1],B[2],12); bot=wall(B[2],B[3],12); arc=wall(B[3],B[0],12,bulge=46)
door(top,236,12); door(bot,110,12); door(right,180,8)
# rooms invented for the test: a strip of studios and changing rooms, a curved hall wall, a slanted office strip
y=64; X0=60.4; c=wall((X0,y),(487.2,y),6)   # 60.4: where the arc is at that height
xs=[70,116,162,208,262,308,354,400,446]
for i,x in enumerate(xs): wall((x,0),(x,y))
for i,x in enumerate(xs[:3]+xs[4:]): door(c,x-X0+14,6,-1,i%2)
for k,x0 in enumerate([70,116,162]):
    for j in range(5): furn('toilet',x0+3,4+j*11,3,20,28) if k!=1 else furn('shower',x0+2,3+j*11,0,36,36)
    for j in range(4): furn('vanity',x0+36,5+j*13,1,48,22)
for x0 in (262,308,354,400):
    for a in range(2):
        for b in range(2): furn('desk',x0+6+a*20,8+b*26,0 if b==0 else 2,60,28)
hall=wall((206,360),(400,360),6); wall((206,360),(134,130),6,bulge=12); wall((134,130),(440,130),6); slant=wall((440,130),(400,360),6)
door(hall,94,12,-1); door(slant,98,8)
for i in range(6):
    t=i/6; a=(440-40*t+0,130+230*t); b=(500-80*(a[1]/400),a[1])
    if i: wall(a,b)
    furn('desk',a[0]+10,a[1]+8,0,60,28); furn('armchair',a[0]+12,a[1]+24,0,30,30)
for i in range(5):
    for j in range(3): furn('dining4',206+i*42,160+j*62,0,72,40)
for i in range(6): furn('sofa',206+i*32,372,0,84,36)
s={'shell':{'name':'Open site','open':True,'w':0,'h':0,'windows':[],'entry':None,'stacks':[],'neighbor':None},'site':{'place':'Houston, Texas','lat':29.98,'lon':-95.5,'tz':'America/Chicago','north':0},'walls':W,'doors':D,'wins':{},'furn':F,'groups':{},'stairs':{},'rooms':{},'clearH':168}
json.dump({'about':'TEST DRAWING, not a design. The outline is the recreation centre of Stroom benchmark 2 (tests/bench/rec_centre.py); the rooms and furniture inside were invented to test the interface on slanted, curved and very long walls.','level':'Level 1 (test)','state':s},open(__file__.replace('make_rec_centre.py','rec-centre.json'),'w'))
print(len(W),'walls',len(D),'doors',len(F),'pieces')
