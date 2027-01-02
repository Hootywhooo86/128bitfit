"""
Bake the turnable 3D muscle figure into lib/muscle-figure/figure3d.json.

Run with `python3 scripts/build-figure-3d.py` after editing the sculpt.
Requires numpy; it is not a build step, so the JSON is committed.
OUTFIT=crawler bakes the Crawler style's figure (scripts/crawler_outfit.py).

The figure is a signed distance field built from ellipsoids, capsules and
rounded boxes, one or more per muscle. Each frame is ray-marched at one ray
per pixel (128x256 standing, 176x256 flexing) and stored as WHAT is at a pixel
(which muscle, or skin, hair, shorts...) and HOW LIT it is (six tones). No
colour is baked in, so the app can paint a muscle by the sets really logged.
"""
import json
import os

from concurrent.futures import ProcessPoolExecutor

import numpy as np

FRAMES = 16
TONES = 6

W,H=128,256
def rot(ax,a):
    c,s=np.cos(a),np.sin(a)
    return np.array({'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax],float)
# ('e', part, centre, radii, tilt about z, tilt about x) | ('c', part, a, b, ra, rb); right half, x>=0, y down, z toward viewer
T=[
('e','head',(0,8.4,.6),(5.7,7,6.8),0,0),('e','head',(0,13.4,2.3),(4.2,4.3,4.8),0,0),('e','head:nose',(0,10.9,7.5),(.95,1.9,1.5),0,-.25),
('e','head',(2.5,8.4,6.3),(2.2,.7,1),.05,0),('e','head:ear',(5.9,10.2,-.2),(.9,2,1.5),0,0),('e','head',(0,14.4,6.6),(1.7,.55,.6),0,0),('e','head',(0,15.5,6.3),(1.5,.6,.6),0,0),
('e','hair',(0,6.6,-.8),(6.3,6.5,7.4),0,0),('e','hair',(0,3.6,3.4),(4.8,2.3,3.9),0,.2),
('c','neck',(0,15,-.8),(0,24,-1.4),4,4.3),('c','neck:scm',(3.6,14.8,-.2),(1,23.6,2.6),1.15,1),
('c','traps',(2.6,17,-2.6),(13.4,25,-1.2),2,2.3),('e','traps',(6.4,26.6,-4.4),(8,3.2,2.2),-.05,0),('e','traps',(3.4,30.5,-5.8),(3.6,7.5,1.6),.42,0),('e','traps',(1.4,38.5,-6),(1.9,8.5,1.2),.1,0),
('e','core',(0,34,0),(13,15.5,6.4),0,0),('e','core',(0,52,0),(9.6,13,6),0,0),
('c','skin:clav',(1.6,25,3.4),(13,24.2,1.2),.9,.9),
('e','chest',(6.9,32,3.5),(7.4,7.2,3.4),-.12,0),('e','chest',(6.9,35.6,4.7),(6,3.4,2.5),.08,0),
('e','lats',(9.6,40,-2.8),(5.2,12.8,4.4),.26,0),('e','lats',(6.4,46,-4.2),(4.4,9.5,2.2),.3,0),('e','middle back',(9.4,32.6,-4.8),(5.2,4.4,2.4),-.35,0),
('c','lower back',(2.3,46.5,-5),(2.5,60,-5),2.1,2.4),
('e','abdominals:obl',(7.9,54.4,.6),(3,7.2,4.9),.08,0),
('e','abdominals:s1',(10.9,41,3.2),(2.8,1.35,1.5),-.5,0),('e','abdominals:s2',(10.4,44.2,3.4),(2.8,1.35,1.5),-.5,0),('e','abdominals:s3',(9.8,47.4,3.6),(2.8,1.35,1.5),-.5,0),
('b','abs0',(2.75,42.6,5.5),(2.35,2.15,1.3),0,0,1.1),('b','abs1',(2.75,47.3,5.5),(2.35,2.1,1.3),0,0,1.1),('b','abs2',(2.7,52,5.2),(2.3,2.1,1.3),0,0,1.1),('b','abs3',(2.5,58.2,4.7),(2.2,3.9,1.3),.1,0,1.2),
('e','shorts',(0,64.2,.4),(10.4,6,6.8),0,0),('c','shorts',(6.6,65,.6),(6.6,71.5,.8),5.9,6.2),
('e','glutes',(5.2,66.6,-4.6),(5.9,6.6,4.5),.1,0),('e','abductors',(11.2,65.5,-.8),(2.6,5.8,3.9),-.05,0),
('c','thigh',(6.7,70,0),(6.3,90,0),5.6,3.7),
('e','quadriceps:rf',(6.6,79.5,3.6),(2.9,11.5,3),.02,0),('e','quadriceps:vl',(10,79.5,1.4),(2.8,11.5,4.3),.08,0),('e','quadriceps:vm',(3.9,86.2,2.5),(2.5,5,3),-.1,0),
('e','adductors',(2.7,75.5,.2),(2.5,8.5,4),-.08,0),
('e','hamstrings:bf',(8.6,82,-3.4),(2.6,10.5,3),.05,0),('e','hamstrings:st',(4.7,82,-3.4),(2.6,10.5,3),-.03,0),
('c','skin:knee',(6.2,90.5,0),(6,97,0),3.5,3.3),('e','skin:cap',(6.1,93.6,2.7),(2.3,2.7,1.9),0,0),
('c','calves:sol',(6,97,-.2),(5.7,116,-.6),3.2,2.1),('e','calves:tib',(7,104,1.7),(1.8,8.8,2.2),.03,0),
('e','calves:lat',(8,102,-2.6),(2.5,6.8,2.9),.06,0),('e','calves:med',(4.3,103,-2.6),(2.5,7.6,2.9),-.04,0),
('c','sock',(5.7,113.5,-.6),(5.7,117.5,-.5),2.6,2.9),
('e','shoe',(6,119.6,-.2),(3,3.2,3.7),0,0),('e','shoe',(6.6,121.2,4.6),(3.3,2.5,6),0,.12),('e','sole',(6.4,123.4,2.7),(3.6,1.3,8),0,0),
]
D=[('e','shoulders:f',(15.6,29.8,2.4),(3.7,6.6,3.4),.38,0),('e','shoulders:s',(18.4,30,-.2),(3.9,7.4,4.4),.14,0),('e','shoulders:r',(16,29.8,-3.2),(3.7,6.2,3),.38,0)]
A=[('c','triceps',(17.2,32,-.3),(20,48,-.3),3.7,2.9),('e','biceps',(18.4,41,2.5),(3.4,7.8,3.4),-.17,0),
('e','triceps:lo',(17.8,40.5,-2.8),(3.1,7.8,3.2),-.17,0),('e','triceps:la',(20.7,39.6,-1.3),(2.5,7.2,3.2),-.17,0),('e','skin:elb',(20.2,49,-1.8),(1.9,1.9,1.7),0,0)]
F=[('c','forearms',(20.2,49.5,0),(22.6,66.5,1.6),3,1.8),('e','forearms:br',(22.4,54,.7),(2.6,7.2,3.1),-.13,-.05),('e','forearms:fl',(19.9,55,.8),(2.3,7,2.9),-.13,-.05),
('e','skin:palm',(22.9,70,2),(1.7,3.6,2.7),-.08,-.1)]
HAND=[('c','skin:f%d'%i,(23.2,72.6,z),(22.9,76.6-abs(i-1.4)*.5,z+.5),.82,.7) for i,z in enumerate((.1,1.5,2.9,4.2))]+[('c','skin:th',(22.2,69,4.2),(21.6,73.4,5.2),.85,.75)]
FIST=[('b','skin:palm',(22.9,71.6,2.2),(2.1,2.3,2.7),-.08,-.1,1.3)]+[('b','skin:k%d'%i,(21.6,73.2,z),(1.5,1.3,.72),0,0,.6) for i,z in enumerate((.2,1.6,3,4.3))]+[('c','skin:th',(21.2,70,4.6),(20,72.4,2.6),1,.9)]
AFLEX=[A[0],('e','biceps',(21.2,41,1),(3.6,7,3.6),-.17,0),('e','biceps',(22.8,41.8,.9),(2.9,4.2,2.9),-.17,0),
('e','triceps:lo',(16.4,41,.4),(2.8,8,3.4),-.17,0),('e','triceps:la',(18.2,40.5,-2.6),(2.8,7.4,2.6),-.17,0),A[4]]
SH=np.array([15.2,28.,0]); EL=np.array([20.2,49.,0])
POSES={'stand':(np.eye(3),np.eye(3),np.eye(3)),
 'flex':(rot('z',-.95),rot('z',-1.5),rot('z',-2.15)@rot('y',.5))}
def parts(pose): return (T,D,AFLEX if pose=='flex' else A,F[:-1]+FIST if pose=='flex' else F+HAND)
def prim(p,q):
    if p[0]=='b':
        m=rot('z',p[4])@rot('x',p[5]); l=np.abs((q-np.array(p[2]))@m)-(np.array(p[3])-p[6]*.6)
        return np.linalg.norm(np.maximum(l,0),axis=1)+np.minimum(l.max(1),0)-p[6]*.6
    if p[0]=='c':
        a,b=np.array(p[2],float),np.array(p[3],float); v=b-a
        t=np.clip(((q-a)@v)/(v@v),0,1); return np.linalg.norm(q-a-t[:,None]*v,axis=1)-(p[4]+(p[5]-p[4])*t)
    r=np.array(p[3]); m=rot('z',p[4])@rot('x',p[5]); l=(q-np.array(p[2]))@m
    k0=np.linalg.norm(l/r,axis=1); k1=np.linalg.norm(l/r/r,axis=1); return k0*(k0-1)/np.maximum(k1,1e-6)
def field(q,pose):
    R1,R2,R3=POSES[pose]; s=q.copy(); s[:,0]=np.abs(s[:,0])
    # inverse maps: rows @ R is multiplication by R transpose
    sd=(s-SH)@R1+SH; sa=(s-SH)@R2+SH; sf=(sa-EL)@R3+EL
    return np.stack([prim(p,s) for p in parts(pose)[0]]+[prim(p,sd) for p in parts(pose)[1]]+[prim(p,sa) for p in parts(pose)[2]]+[prim(p,sf) for p in parts(pose)[3]])
K=.55
def sdf(q,pose):
    d=field(q,pose); m=d.min(0); return m-K*np.log(np.exp(-(d-m)/K).sum(0)),d
def render(yaw,pose='stand'):
    R=rot('y',yaw); wv=W if pose=='stand' else 176
    top=0 if pose=='stand' else 0
    X,Y=np.meshgrid((np.arange(wv)+.5)/2-wv/4,(np.arange(H)+.5)/2-.8); n=X.size
    o=np.stack([X.ravel(),Y.ravel(),np.full(n,40.)],1); z=np.full(n,40.); live=np.ones(n,bool); hit=np.zeros(n,bool)
    for _ in range(70):
        i=np.where(live)[0]
        if not len(i): break
        p=o[i].copy(); p[:,2]=z[i]; d,_f=sdf(p@R,pose)
        hit[i[d<.03]]=True; z[i]-=np.maximum(d*.8,.02); live[i]=(d>=.03)&(z[i]>-40)
    i=np.where(hit)[0]; p=o[i].copy(); p[:,2]=z[i]
    e=.12; f=lambda q:sdf(q@R,pose)[0]; g=np.stack([f(p+np.eye(3)[k]*e)-f(p-np.eye(3)[k]*e) for k in range(3)],1); N=g/np.linalg.norm(g,axis=1,keepdims=True)
    d=sdf(p@R,pose)[1]; lab=d.argmin(0); s=p@R
    L=np.array([-.5,-.62,.6]);L/=np.linalg.norm(L); B=np.array([.85,-.15,-.35]);B/=np.linalg.norm(B)
    ao=np.ones(len(i))
    for k in (1,2.2,4): ao-=np.clip(k-f(p+N*k),0,None)/k*.26
    # shadow cast by the key light
    sh=np.ones(len(i)); t=np.full(len(i),1.2)
    for _ in range(22):
        h=f(p+N*.3+L*t[:,None]); sh=np.minimum(sh,np.clip(.35+5*h/t,0,1)); t+=np.clip(h,.5,3)
    lit=.10+.80*np.clip(N@L,0,1)*(.45+.55*sh)+.10*np.clip(-N[:,1]*.5+.5,0,1)+.34*np.clip(N@B,0,1)**1.5
    lit*=np.clip(ao,.25,1)
    part=np.full(n,'',object); side=np.where(s[:,0]>0,'L','R'); part[i]=np.array([p[1] for g_ in parts(pose) for p in g_],object)[lab]
    # surfaces named by where they are, not by which primitive
    P=part[i]
    P[(P=='core')&(s[:,2]>-1.2)&(s[:,1]<38)]='chest'; P[(P=='core')&(s[:,2]>-1.2)]='abdominals:obl'; P[P=='core']='lats:side'
    P[(P=='thigh')&(s[:,2]>0)]='quadriceps:rf'; P[P=='thigh']='hamstrings:bf'
    face=np.isin(P,['hair'])&(s[:,2]>1.6)&(s[:,1]>4.9)&(s[:,1]<13); P[face]='head'
    P[np.isin(P,['head'])&(s[:,2]<=.4)&(s[:,1]<13.5)]='hair'
    part[i]=P; sd=np.full(n,'',object); sd[i]=np.where(np.abs(s[:,0])<.02,'',side)
    light=np.zeros(n); light[i]=lit; zz=np.full(n,-99.); zz[i]=p[:,2]
    face=np.zeros((n,3)); face[i]=s
    return dict(w=wv,part=part.reshape(H,wv),side=sd.reshape(H,wv),light=light.reshape(H,wv),z=zz.reshape(H,wv),s=face.reshape(H,wv,3))

# ---- bake
MUSCLES=['neck','traps','shoulders','chest','biceps','triceps','forearms','abdominals','lats','middle back','lower back','glutes','abductors','adductors','quadriceps','hamstrings','calves']
OTHER=['skin','hair','shorts','shoe','sole','line']
MATS=MUSCLES+OTHER
NON={'head':'skin','skin':'skin','hair':'hair','shorts':'shorts','shoe':'shoe','sole':'sole','sock':'sole'}
if os.environ.get('OUTFIT')=='crawler':
    import sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
    from crawler_outfit import dress; dress(sys.modules[__name__])
def mat(p):
    if p.startswith('abs'): return 'abdominals'
    g=p.split(':')[0]; return NON.get(g,g)
def bake(j):
    """One frame as an array of 0 (empty) or 1 + material * TONES + tone."""
    pose,k=j; r=render(-2*np.pi*k/FRAMES,pose)
    P,S,Z,s=r['part'],r['side'],r['z'],r['s']; h,w=P.shape; out=np.zeros((h,w),int)
    at=lambda y,x:P[y,x] if 0<=y<h and 0<=x<w else ''
    code=lambda m,t:1+MATS.index(m)*TONES+t
    for y in range(h):
        for x in range(w):
            p=P[y,x]
            if not p:
                if any(at(y+a,x+b) for a,b in((0,1),(1,0),(0,-1),(-1,0))): out[y,x]=code('line',0)
                continue
            m=mat(p); t=r['light'][y,x]**.8*TONES*1.02
            for a,b in((0,1),(1,0),(0,-1),(-1,0)):
                if at(y+a,x+b) and Z[y+a,x+b]-Z[y,x]>1.6: t-=1.7; break
            for a,b in((0,1),(1,0)):
                q=at(y+a,x+b)
                if q and (q!=p or (S[y+a,x+b]!=S[y,x] and m in MUSCLES)) and (m in MUSCLES or ':' in p or ':' in q) and not p[:4]==q[:4]=='head':
                    t=min(t-1.7,1.9)
            out[y,x]=code(m,int(np.clip(t,0,TONES-1)))
    # The face is placed on the model, so it turns with the head.
    ax,yy=np.abs(s[...,0]),s[...,1]; fr=np.array([[p.startswith('head') for p in row] for row in P])&(s[...,2]>4.2)
    def put(m,c): out[m&fr]=c
    put((ax>1.1)&(ax<4.3)&(np.abs(yy-8.2-.06*(ax-2.6)**2)<.42),code('hair',1))
    put((ax>1.5)&(ax<3.9)&(yy>9.25)&(yy<10.8),code('sole',5)); put((ax>2.1)&(ax<3.3)&(yy>9.25)&(yy<10.8),code('line',0)); put((ax>1.4)&(ax<4)&(yy>8.95)&(yy<9.4),code('line',0))
    put((ax<2)&(np.abs(yy-14.95)<.3),code('skin',1))
    # Single stray pixels cost a path run each and read as noise: give them their neighbours' value.
    for y in range(h):
        for x in range(1,w-1):
            l,c,n=out[y,x-1],out[y,x],out[y,x+1]
            if c!=l and l==n and l and (c-1)//TONES==(l-1)//TONES and c and abs(c-l)==1: out[y,x]=l
    return out
def pack(a):
    """Runs over the whole frame, two characters each: value, then length."""
    f=a.ravel(); o=[]; i=0
    while i<len(f):
        e=i
        while e<len(f) and f[e]==f[i] and e-i<200: e+=1
        o.append(chr(48+int(f[i]))+chr(48+e-i)); i=e
    return ''.join(o)
if __name__=='__main__':
    jobs=[(p,k) for p in ('stand','flex') for k in range(FRAMES)]
    with ProcessPoolExecutor(int(os.environ.get('JOBS','4'))) as ex: frames=list(ex.map(bake,jobs))
    out={'tones':TONES,'materials':MATS,'height':H,'poses':{}}
    for n,pose in enumerate(('stand','flex')):
        fs=frames[n*FRAMES:(n+1)*FRAMES]
        out['poses'][pose]={'width':int(fs[0].shape[1]),'frames':[pack(f) for f in fs]}
    to=os.path.join(os.path.dirname(__file__),'..','lib','muscle-figure','figure3d-crawler.json' if os.environ.get('OUTFIT')=='crawler' else 'figure3d.json')
    json.dump(out,open(to,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
    print(os.path.getsize(to)//1024,'KB;','runs per frame',[len(f)//2 for f in out['poses']['stand']['frames']])
