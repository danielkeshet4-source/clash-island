"""Neon Rebel, an owner-only skin. Run from the game folder; it shares the shape helpers of build_rebel_skin.py."""
import sys,json,struct,io,re,numpy as np,trimesh
from scipy.spatial import cKDTree
from PIL import Image
import json,struct,io,numpy as np
from PIL import Image
def load(p='public/models/street_king.glb'):
    b=open(p,'rb').read(); L=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+L]); B=b[28+L:]
    def acc(i):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]; t={5120:'i1',5121:'u1',5122:'i2',5123:'u2',5125:'u4',5126:'f4'}[a['componentType']]
        off=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0); sz=np.dtype(t).itemsize*n
        if st and st!=sz: r=np.stack([np.frombuffer(B,t,n,off+k*st) for k in range(a['count'])])
        else: r=np.frombuffer(B,t,a['count']*n,off).reshape(-1,n)
        if a.get('normalized'): r=r/np.iinfo(t).max
        return r
    imgs=[Image.open(io.BytesIO(B[g['bufferViews'][i['bufferView']].get('byteOffset',0):][:g['bufferViews'][i['bufferView']]['byteLength']])).convert('RGB') for i in g['images']]
    out={}
    for p in g['meshes'][0]['primitives']:
        a=p['attributes']; out[g['materials'][p['material']]['name']]=dict(v=acc(a['POSITION']).astype(float),n=acc(a['NORMAL']).astype(float),uv=acc(a['TEXCOORD_0']).astype(float),j=acc(a['JOINTS_0']).astype(int),w=acc(a['WEIGHTS_0']).astype(float),f=acc(p['indices']).reshape(-1,3).astype(int))
    return g,out,imgs,acc(g['skins'][0]['inverseBindMatrices']).reshape(-1,4,4)
VAR='human'  # 'glow' paints the skin purple to orange as well
src=open('tools/build_rebel_skin.py').read().split('# =============== HEAD')[0]
exec(src); OUT='public/models/neon_rebel.glb'
G,M,I,ib=load()
rng=np.random.default_rng(4)
BLK=rgb('121118'); INK=rgb('1b1a22')
STOPS=np.array([rgb('3a1fc0'),rgb('5b2ba6'),rgb('8a3380'),rgb('b83f4e'),rgb('d9542a')])
def grad(t):
    t=np.clip(t,0,1)*4; i=np.minimum(t.astype(int),3); u=(t-i)[:,None]; return STOPS[i]*(1-u)+STOPS[i+1]*u
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
Cz=-.035
# ---- limbs as axes ----
def seg(p,a,b):
    a,b=V(*a),V(*b); ab=b-a; t=(p-a)@ab/(ab@ab); return t,p-a-np.clip(t,0,1)[:,None]*ab,ab/np.linalg.norm(ab)
SH,EL,WR=(.205,1.6,-.037),(.318,1.3,-.05),(.392,1.045,-.03)
HI,KN,AN=(.102,1.0,-.032),(.159,.568,-.03),(.2,.17,-.036)
def sd(A):return tuple(np.array(A)*[-1,1,1])
def polar(p,pts,d):   # position along a two-part limb (0..1) and angle away from direction d
    a,b,c=[V(*q) for q in pts]; l1,l2=np.linalg.norm(b-a),np.linalg.norm(c-b)
    t1,r1,u1=seg(p,a,b); t2,r2,u2=seg(p,b,c); use=np.linalg.norm(r2,axis=1)<np.linalg.norm(r1,axis=1)
    s=np.where(use,l1+t2*l2,t1*l1)/(l1+l2); w=ss(l1/(l1+l2)-.1,l1/(l1+l2)+.1,s)[:,None]
    r=r1*(1-w)+r2*w; u=u1*(1-w)+u2*w; u/=np.linalg.norm(u,axis=1)[:,None]
    d=V(*d); dd=d-u*(u@d)[:,None]; dd/=np.linalg.norm(dd,axis=1)[:,None]
    r=r-u*(r*u).sum(1)[:,None]; side=np.cross(u,dd)
    return s,np.arctan2((r*side).sum(1),(r*dd).sum(1))
def rrect(x,y,hx,hy,r):
    qx,qy=np.abs(x)-hx+r,np.abs(y)-hy+r
    return np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
# panel fields, negative inside
def p_front(p,front=1):
    hw=.092+.03*ss(1.1,1.5,p[:,1]); d=rrect(p[:,0]*(.115/hw),p[:,1]-1.36,.115,.205,.035)
    return np.maximum(d,(.02-(p[:,2]-Cz)*front))
def p_arm(sx):
    def f(p):
        s,a=polar(p*[sx,1,1],(SH,EL,WR),(.75,.1,.75)); return rrect(a*.062,(s-.5)*.6,.058,.215,.03)
    return f
def p_leg(sx):
    def f(p):
        s,a=polar(p*[sx,1,1],(HI,KN,AN),(.35,0,.95)); return rrect(a*.08,(s-.485)*.85,.066,.315,.034)
    return f
def inset(f,panel,depth=.0045): return lambda p:f(p)+depth*(1-ss(-.012,.0,panel(p)))
def folds(p,spots):
    o=0
    for (c,rad,amp,fr,ax) in spots:
        q=p-V(*c); o=o+amp*np.exp(-(q**2).sum(1)/rad**2)*np.sin(q@V(*ax)*fr+2.2*np.sin(q[:,0]*31+q[:,2]*23))
    return o
parts=[]
def emit(f,lo,hi,col,tris,panel=None,res=.0065,kind='Cloth',near='Cloth',extra=()):
    m=mesh(f,lo,hi,res); v,fc=np.asarray(m.vertices),np.asarray(m.faces)
    v,fc=fs.simplify(v.astype(np.float32),fc,1-tris/len(fc)) if len(fc)>tris else (v,fc); v=v.astype(float)
    cuts=([panel,lambda p:panel(p)+.007] if panel else [])+list(extra)
    for c in cuts: v,fc=cut(v,fc,c)
    e=.0025; n=np.stack([f(v+V(*(e*np.eye(3)[k])))-f(v-V(*(e*np.eye(3)[k]))) for k in range(3)],1); n/=np.linalg.norm(n,axis=1)[:,None]+1e-9
    paint(v,fc,n,col,kind,near)
def paint(v,fc,n,col,kind,near):
    c=col(v[fc].mean(1),v[fc]) if callable(col) else np.tile(col,(len(fc),3,1)).reshape(len(fc),3,3)
    if c.ndim==2: c=np.repeat(c[:,None],3,1)
    parts.append(dict(v=v[fc].reshape(-1,3),n=n[fc].reshape(-1,3),c=np.clip(c.reshape(-1,3),0,1),kind=kind,near=near))
def solid(m,col,kind='Cloth',near='Cloth',smooth=60):
    s=trimesh.graph.smooth_shade(m,angle=np.radians(smooth)); paint(np.asarray(s.vertices,float),np.asarray(s.faces),np.array(s.vertex_normals,float),col,kind,near)
def pcol(panel,t):
    def c(mid,tri):
        d=panel(mid); k=tri.reshape(-1,3); g=grad(t(k)).reshape(tri.shape)
        g=g*(1.0+.05*np.sin(k[:,1]*400)).reshape(len(tri),3,1)*.97
        out=np.where((d<0)[:,None,None],g,INK); return np.where(((d<0)&(d>-.007))[:,None,None],np.clip(g*1.35+.06,0,1),out)
    return c
# the whole cloth runs from purple to orange, no black
def whole(t): return lambda mid,tri: grad(t(tri.reshape(-1,3))).reshape(tri.shape)*1.0
TOP=lambda p:(1.7-p[:,1])/.6
LEG=lambda p:(1.06-p[:,1])/.8
def g1(t): return grad(np.array([t]))[0]
# ---- jersey ----
def body(p):
    q=p-V(0,0,Cz)
    b=union(.06,ell((0,1.5,0),(.185,.17,.118)),ell((0,1.3,0),(.158,.24,.112)),cone((-.15,1.588,0),(.15,1.588,0),.064,.064),cone((0,1.6,0),(0,1.665,.008),.1,.078),ell((0,1.16,0),(.163,.13,.118)))
    return b(q)
SP=[((.12,1.15,.05),.12,.004,95,(.25,1,0)),((-.12,1.15,.05),.12,.004,95,(-.25,1,0)),((.0,1.12,-.14),.14,.0045,90,(0,1,0)),((.17,1.47,.05),.07,.0045,110,(1,.7,0)),((-.17,1.47,.05),.07,.0045,110,(-1,.7,0))]
fr=lambda p:np.minimum(p_front(p),p_front(p,-1))
Pa={sx:p_arm(sx) for sx in (1,-1)}
def sleeve(sx):
    m_=lambda A:tuple(np.array(A)*[sx,1,1])
    return union(.03,cone(m_((.165,1.596,-.036)),m_((.232,1.535,-.038)),.06,.067),cone(m_((.225,1.545,-.038)),m_(EL),.068,.057),cone(m_(EL),m_(WR),.057,.046))
SL={sx:sleeve(sx) for sx in (1,-1)}
for sx in (1,-1):
    m_=lambda A,sx=sx:tuple(np.array(A)*[sx,1,1])
    SP+=[(m_((.31,1.33,0)),.085,.0055,105,(0,1,.35)),(m_((.3,1.28,-.08)),.07,.004,95,(0,1,0)),(m_((.375,1.1,-.02)),.06,.0045,130,(0,1,.2)),(m_((.24,1.49,.03)),.06,.0035,95,(sx*.6,1,0))]
arm=lambda p:np.minimum(Pa[1](p)+(p[:,0]<0)*9,Pa[-1](p)+(p[:,0]>0)*9)
# the chest panel only lives on the chest, the sleeve panels only on the sleeves
onarm=lambda p:np.minimum(SL[1](p),SL[-1](p))<body(p)-.004
allp=lambda p:np.where(onarm(p),np.maximum(arm(p),-9),fr(p))
def topf(p):
    A=[np.maximum(SL[k](p),1.052-p[:,1]) for k in (1,-1)]; B=np.maximum(body(p),1.085-p[:,1])
    d=smin(smin(B,A[0],.05),A[1],.05); return np.maximum(d+folds(p,SP),-cone((0,1.66,Cz+.005),(0,1.9,Cz+.02),.074,.09)(p))
emit(topf,(-.47,1.03,-.19),(.47,1.69,.12),whole(TOP),13000,None,.006)
solid(band((0,1.092,Cz),(0,1,0),.166,.121,.058,.015,48),g1(1)*.86)
def ring(c,rx,rz,r,n=64): return [V(c[0]+np.sin(a)*rx,c[1]+np.cos(a)*(c[3] if len(c)>3 else 0),c[2]+np.cos(a)*rz) for a in np.linspace(0,2*np.pi,n,endpoint=False)]
# stand-up collar, with a lit edge
for y,r,col in ((1.66,.0125,g1(.05)),(1.676,.013,g1(.03)),(1.692,.013,g1(.01)),(1.708,.0125,g1(0))):
    solid(tube(ring((0,y,Cz+.012,.012),.086-(y-1.66)*.12,.082-(y-1.66)*.1,0),r,8,True),col)
# ---- sleeves, cuffs ----
for sx in (1,-1):
    m_=lambda A:tuple(np.array(A)*[sx,1,1])
    # wristband in four blocks, gold to red, like the drawing
    ax=V(*m_(WR))-V(*m_(EL)); ax/=np.linalg.norm(ax); cen=V(*m_(WR))-ax*.018
    cu=lambda p,cen=cen,ax=ax:np.maximum(np.linalg.norm(np.cross(p-cen,ax),axis=1)-(.0585-.0035*(np.abs((p-cen)@ax)/.036)**4),np.abs((p-cen)@ax)-.036)
    gx=[rgb('e0b13a'),rgb('d98a2c'),rgb('d0602a'),rgb('c02c2c')]
    fld=[lambda p,k=k:(p[:,0]-cen[0])*sx+p[:,2]*0-k for k in (-.03,0,.03)]
    def cc(mid,tri,cen=cen,sx=sx):
        x=(mid[:,0]-cen[0])*sx; return np.array(gx)[np.digitize(-x,(-.03,0,.03))]
    emit(cu,tuple(cen-.075),tuple(cen+.075),cc,1800,None,.005,'Shine',extra=fld)
# ---- trousers ----
for sx in (1,-1):
    m_=lambda A:tuple(np.array(A)*[sx,1,1])
    l0=union(.05,cone(m_(HI),m_(KN),.102,.077),cone(m_(KN),m_((.196,.235,-.036)),.077,.06),ell(m_((.085,1.03,-.04)),(.09,.1,.112)))
    S=[(m_((.16,.6,.05)),.09,.0055,95,(0,1,.2)),(m_((.155,.53,-.09)),.09,.005,90,(0,1,0)),(m_((.19,.29,0)),.1,.007,110,(.1*sx,1,.25)),(m_((.08,.95,.06)),.09,.0045,85,(sx*.9,1,0))]
    P=p_leg(sx); lg=(lambda s0,S,P,sx:lambda p:np.maximum.reduce([s0(p)+folds(p,S),-p[:,0]*sx-.002,p[:,1]-1.09,.225-p[:,1]]))(l0,S,P,sx)
    lo,hi=sorted([-sx*.01,sx*.31]); emit(lg,(lo,.2,-.18),(hi,1.1,.12),whole(LEG),4600,None)
    solid(band(m_((.198,.232,-.036)),(sx*.1,-1,0),.05,.05,.05,.014,26),g1(1)*.86)
# ---- hair: the short crop of the base, dark grey, long jagged fringe over a blue band ----
def comps(m):
    u,inv=np.unique(m['v'].round(4),axis=0,return_inverse=True); inv=inv.ravel(); t=trimesh.Trimesh(u,inv[m['f']],process=False)
    lab=trimesh.graph.connected_component_labels(t.edges_unique,node_count=len(u)); return lab[inv]
sk=M['Skin']; hr=M['Hair']; hl=comps(hr); ymax=np.array([hr['v'][hl==k,1].max() for k in range(hl.max()+1)]); cnt=np.bincount(hl); hand=ymax[hl]<1.3; print('hand parts',[(int(cnt[k]),hr['v'][hl==k].min(0).round(3).tolist(),hr['v'][hl==k].max(0).round(3).tolist()) for k in range(len(cnt)) if ymax[k]<1.3])
HC=V(0,1.97,-.022)
hv=hr['v'][~hand]
def rad(v,a,y,wa,wy,q):
    A=np.arctan2(v[:,0]-HC[0],v[:,2]-HC[2]); k=(np.abs(np.angle(np.exp(1j*(A-a))))<wa)&(np.abs(v[:,1]-y)<wy)
    r=np.hypot(v[k,0]-HC[0],v[k,2]-HC[2]); return np.quantile(r,q) if k.any() else 0
an=np.linspace(0,2*np.pi,96,endpoint=False); by=lambda a:2.008+.0*a-.028*(1-np.cos(a))/2
R=np.array([max(rad(sk['v'],a,by(a),.2,.02,.95),rad(hv,a,by(a),.2,.02,.6)) for a in an])
for _ in range(6): R=np.maximum(R,(np.roll(R,1)+np.roll(R,-1))/2)
for _ in range(10): R=(R+np.roll(R,1)+np.roll(R,-1))/3
R+=.004
_v=hr['v'].copy(); _a=np.arctan2(_v[:,0]-HC[0],_v[:,2]-HC[2]); _r=np.hypot(_v[:,0]-HC[0],_v[:,2]-HC[2])
_lim=np.interp(_a%(2*np.pi),np.r_[an,2*np.pi],np.r_[R,R[0]])-.004; _k=(~hand)&(np.abs(_v[:,1]-by(_a))<.038)&(_r>_lim)
_s=np.where(_k,_lim/np.maximum(_r,1e-6),1); _v[:,0]=HC[0]+(_v[:,0]-HC[0])*_s; _v[:,2]=HC[2]+(_v[:,2]-HC[2])*_s; hr['v']=_v
prof=[(-.021,0),(-.0195,.0055),(-.012,.0075),(.012,.0075),(.0195,.0055),(.021,0)]
vs=np.array([[HC[0]+np.sin(a)*(r+o),by(a)+h,HC[2]+np.cos(a)*(r+o)] for a,r in zip(an,R) for h,o in prof]); k=len(prof); fc=[]
for i in range(96):
    j=(i+1)%96
    for s in range(k-1): fc+=[[i*k+s,j*k+s,j*k+s+1],[i*k+s,j*k+s+1,i*k+s+1]]
bm=trimesh.Trimesh(vs,np.array(fc),process=False)
blues=[rgb('2b21b8'),rgb('3a35d0'),rgb('8fc0cc'),rgb('3f74c4'),rgb('5aa0d8'),rgb('2b3fc0')]
def bcol(mid,tri):
    a=np.angle(np.exp(1j*np.arctan2(mid[:,0],mid[:,2]-HC[2]))); i=((a+np.pi)/(2*np.pi)*24+.5).astype(int)%24
    seq=np.array([0,1,3,0,5,1,4,3,0,5,1,0,2,2,3,4,3,0,1,5,3,0,1,5]); return np.array(blues)[seq[i]]
solid(bm,bcol,'Cloth','Skin',50)
def lockm(pts,w,th,col):
    P=np.array(pts); n=len(P); vs=[]
    for i,p in enumerate(P):
        d=P[min(i+1,n-1)]-P[max(i-1,0)]; d/=np.linalg.norm(d); o=p-HC; o-=d*(o@d); o/=np.linalg.norm(o); a=np.cross(d,o); t=i/(n-1)
        W=w*(.75+.5*t if t<.45 else (1-t)*1.78); W=max(W,.0006); vs+=[p+a*W,p+o*th*(1-t*.7),p-a*W,p-o*th*.3]
    f=[]
    for i in range(n-1):
        for s in range(4): q=(s+1)%4; f+=[[i*4+s,i*4+q,i*4+4+q],[i*4+s,i*4+4+q,i*4+4+s]]
    m=trimesh.Trimesh(np.array(vs),np.array(f),process=False); m.fix_normals(); solid(m,col,'Lock','Skin',70)
GREY=rgb('34343c')
top=hv[:,1].max()
def lock_at(a,drop,w,seed):
    r=np.interp(a%(2*np.pi),np.r_[an,2*np.pi],np.r_[R,R[0]]); ybot=by(a)-drop; pts=[]
    for t in np.linspace(0,1,9):
        ph=(1-t)*1.15
        y=ybot+(top+.004+.016*np.cos(seed*70)-ybot)*np.sin(ph)/np.sin(1.15); rr=(r+.0145)*np.cos(ph)**(.62+.25*abs(np.sin(seed*40)))*(1 if y>by(a)-.02 else 1-.9*(by(a)-.02-y))
        aa=a+seed*(1-t)*.5; pts.append(V(HC[0]+np.sin(aa)*rr,y,HC[2]+np.cos(aa)*rr))
    lockm(pts,w,.009,np.clip(GREY*rng.uniform(.8,1.3),0,1))
for a0,dr,w in ((-1.08,.052,.02),(-.86,.012,.022),(-.62,.034,.024),(-.38,-.022,.022),(-.2,-.012,.022),(.03,.004,.026),(.24,-.022,.022),(.44,.036,.025),(.68,-.004,.022),(.9,.02,.022),(1.1,.058,.02)): lock_at(a0,dr,w,rng.uniform(-.3,.3))
for a0 in np.arange(1.3,5.05,.2): lock_at(a0,rng.uniform(-.018,.045),.024,rng.uniform(-.35,.35))
for a0 in np.arange(0,2*np.pi,.17): lock_at(a0+.05,-.045+rng.uniform(-.02,.014),.024,rng.uniform(-.6,.6))
for a0 in np.arange(0,2*np.pi,.33): lock_at(a0,-.075+rng.uniform(-.02,.01),.022,rng.uniform(-1.2,1.2))
# ---- shoes from the base, black with orange ----
sh=M['Shine']; sl=comps(sh); st=np.array([sh['v'][sl==k,1].max() for k in range(sl.max()+1)]); shoe=st[sl]<.3
tex=np.asarray(I[5]).astype(float)/255
def sample(t,uv): h,w=t.shape[:2]; return t[np.clip((uv[:,1]%1*h).astype(int),0,h-1),np.clip((uv[:,0]%1*w).astype(int),0,w-1)]
def shoes(m,keep):
    f=m['f'][keep[m['f'][:,0]]]; uv=m['uv'][f]
    # split each face so the painted stripes stay crisp
    v3,n3=m['v'][f],m['n'][f]; w3=m['j'][f],m['w'][f]
    mid=sample(tex,uv.mean(1)); blue=(mid[:,2]-mid[:,0])>.18; lum=mid.mean(1); y=v3[:,:,1].mean(1)
    c=np.where(blue[:,None],rgb('d9542a'),np.where((y<.045)[:,None],rgb('2a2833'),np.where((y<.07)[:,None],rgb('6a35b0'),INK*1.25)))
    parts.append(dict(v=v3.reshape(-1,3),n=n3.reshape(-1,3),c=np.repeat(c,3,0),kind='Shine',near='Shine'))
shoes(sh,shoe)
ck=comps(M['Cloth']); ct=np.array([M['Cloth']['v'][ck==k,1].max() for k in range(ck.max()+1)]); sock=(ct[ck]<.4)
q=M['Cloth']; f=q['f'][sock[q['f'][:,0]]]; parts.append(dict(v=q['v'][f].reshape(-1,3),n=q['n'][f].reshape(-1,3),c=np.tile(BLK,(f.size,1)),kind='Cloth',near='Cloth'))
# ---- write ----
tree={k:cKDTree(m['v']) for k,m in M.items()}
def weights(v,near):
    if near=='Skin': j=np.zeros((len(v),4),int); w=np.zeros((len(v),4)); j[:,0]=1; w[:,0]=1; return j,w
    m=M[near]; d,i=tree[near].query(v,k=6); a=1/(d+.004)**2; a/=a.sum(1)[:,None]; W=np.zeros((len(v),10))
    for k in range(6):
        for s in range(4): np.add.at(W,(np.arange(len(v)),m['j'][i[:,k],s]),a[:,k]*m['w'][i[:,k],s])
    W/=W.sum(1)[:,None]; j=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,j,1); return j,w/w.sum(1)[:,None]
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
prims=[]
def prim(mat,v,n,j,w,c=None,uv=None,f=None):
    if f is None:
        key=np.round(np.c_[v,n*.5,c,],3); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); f=inv.ravel().reshape(-1,3); v,n,j,w,c=v[first],n[first],j[first],w[first],c[first]
    f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]; prims.append((mat,v,n,j,w,c,uv,f))
for kind,mat in (('Cloth','Suit'),('Shine','Shiny'),('Lock','Locks')):
    L=[p for p in parts if p['kind']==kind]; W=[weights(p['v'],p['near']) for p in L]
    prim(mat,*[np.vstack([p[k] for p in L]) for k in ('v','n')],np.vstack([w[0] for w in W]),np.vstack([w[1] for w in W]),np.vstack([p['c'] for p in L]))
def keepf(m,mask): f=m['f'][mask[m['f'][:,0]]]; u,inv=np.unique(f,return_inverse=True); return u,inv.reshape(-1,3)
# skin: natural, or the drawing's own purple to orange
def skin_col(v,hands=False):
    if VAR=='human':
        return np.ones((len(v),3))
    if hands: return np.tile(STOPS[4]*.95+.05,(len(v),1))
    t=(2.03-v[:,1])/.27+np.clip(-v[:,0]/.12,-1,1)*.12; return np.clip(grad(t)*1.12+.05,0,1)
u,f=keepf(sk,np.ones(len(sk['v']),bool)); prim('Skin',sk['v'],sk['n'],sk['j'],sk['w'],skin_col(sk['v']),sk['uv'],sk['f'])
u,f=keepf(hr,hand); prim('Hands',hr['v'][u],hr['n'][u],hr['j'][u],hr['w'][u],skin_col(hr['v'][u],True),hr['uv'][u],f)
u,f=keepf(hr,~hand); prim('Hair',hr['v'][u],hr['n'][u],hr['j'][u],hr['w'][u],None,hr['uv'][u],f)
ey=M['Eye']; prim('Eye',ey['v'],ey['n'],ey['j'],ey['w'],None,ey['uv'],ey['f'])
def neutral(im,gain):
    a=np.asarray(im).astype(float)/255; l=a@[.3,.59,.11]; ref=np.median(l[l>.45]); return Image.fromarray((np.clip(l/ref*gain,0,1)[...,None].repeat(3,2)*255).astype(np.uint8))
t_skin=I[0] if VAR=='human' else neutral(I[0],.93); t_hair=I[2] if VAR=='human' else neutral(I[2],.93)
hg=np.asarray(I[2]).astype(float)/255; l=hg@[.3,.59,.11]; dark=Image.fromarray((np.clip(np.where(l>.42,.13,l*1.15)[...,None]*[1,1,1.12]+.05,0,1)*255).astype(np.uint8))
if VAR=='human':  # two streaks of the drawing's colours on the cheeks
    pass
images=[t_skin,I[1],t_hair,dark]; tx={'Skin':0,'Eye':1,'Hands':2,'Hair':3}; rough={'Skin':.62,'Eye':.15,'Hands':.62,'Hair':.7,'Suit':.78,'Shiny':.38,'Locks':.6}
buf=bytearray(); views=[]; accs=[]
def push(a,typ,comp,target=None,norm=False,mm=False):
    while len(buf)%4: buf.append(0)
    views.append({'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes,**({'target':target} if target else {})}); buf.extend(a.tobytes())
    d={'bufferView':len(views)-1,'componentType':comp,'count':len(a) if typ!='SCALAR' else a.size,'type':typ}
    if norm:d['normalized']=True
    if mm:d['min'],d['max']=a.min(0).tolist(),a.max(0).tolist()
    accs.append(d); return len(accs)-1
mats=[];P=[]
for mat,v,n,j,w,c,uv,f in prims:
    n=n/(np.linalg.norm(n,axis=1)[:,None]+1e-9)
    at={'POSITION':push(v.astype('f4'),'VEC3',5126,34962,mm=True),'NORMAL':push(n.astype('f4'),'VEC3',5126,34962),'JOINTS_0':push(j.astype('u1'),'VEC4',5121,34962)}
    wb=np.round(w*255).astype(int); wb[np.arange(len(wb)),wb.argmax(1)]+=255-wb.sum(1); at['WEIGHTS_0']=push(wb.astype('u1'),'VEC4',5121,34962,True)
    if c is not None: at['COLOR_0']=push(np.c_[np.round(lin(c)*65535),np.full(len(c),65535)].astype('u2'),'VEC4',5123,34962,True)
    if uv is not None: at['TEXCOORD_0']=push(uv.astype('f4'),'VEC2',5126,34962)
    P.append({'attributes':at,'indices':push(f.astype('u4').ravel(),'SCALAR',5125,34963),'material':len(mats)})
    pb={'metallicFactor':0,'roughnessFactor':rough[mat]}
    if mat in tx: pb['baseColorTexture']={'index':tx[mat]}
    mats.append({'name':mat,'pbrMetallicRoughness':pb,**({'doubleSided':True} if mat in('Locks','Hair','Suit') else {})})
ims=[]
for im in images:
    o=io.BytesIO(); im.save(o,'JPEG',quality=90); a=np.frombuffer(o.getvalue(),'u1')
    while len(buf)%4: buf.append(0)
    views.append({'buffer':0,'byteOffset':len(buf),'byteLength':len(a)}); buf.extend(a.tobytes()); ims.append({'bufferView':len(views)-1,'mimeType':'image/jpeg'})
nodes=json.loads(json.dumps(G['nodes']))
i_=push(ib.reshape(-1,16).astype('f4'),'MAT4',5126)
sk_=[{**G['skins'][0],'inverseBindMatrices':i_}]
nodes[-1]={**nodes[-1],'name':'skin_mesh'}
while len(buf)%4: buf.append(0)
g={'asset':{'version':'2.0','generator':'tools for Clash Island'},'scene':0,'scenes':G['scenes'],'nodes':nodes,'meshes':[{'name':'gradient','primitives':P}],'skins':sk_,'materials':mats,'textures':[{'source':i,'sampler':0} for i in range(len(ims))],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':ims,'accessors':accs,'bufferViews':views,'buffers':[{'byteLength':len(buf)}]}
js=json.dumps(g,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+bytes(buf))
print(OUT,'tris',sum(len(p[-1]) for p in prims),'bytes',28+len(js)+len(buf))
