"""Royal Poodle, an owner-only skin: sculpted and painted from the owner's character sheet.
Run:  python3 tools/build_royal_poodle.py sheet.png public/models/royal_poodle.glb   (needs numpy opencv scipy scikit-image trimesh fast_simplification xatlas)
Shapes are measured in the sheet's own pixels: X from the middle, Y up from the ground, Z forward."""
import sys,json,struct,numpy as np,cv2,trimesh,xatlas,fast_simplification as fs
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates
SHEET,OUT=sys.argv[1],sys.argv[2]
im=cv2.imread(SHEET)[:,:,::-1].astype(np.float32)
S=2.27/913;G=1203.           # pixels to metres, ground line
A=lambda *a:np.array(a,float)
ip=lambda y,ys,vs:np.interp(y,ys,vs)
py=lambda *a:G-np.array(a,float)[::-1]
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def ell(c,r):
    c,r=A(*c),A(*r)
    def f(p):
        q=(p-c)/r;k=np.linalg.norm(q,axis=1);g=np.linalg.norm(q/r,axis=1);return k*(k-1)/np.maximum(g,1e-9)
    return f
def cone(a,b,r1,r2):
    a,b=A(*a),A(*b);ab=b-a
    def f(p):
        t=np.clip((p-a)@ab/(ab@ab),0,1);return np.linalg.norm(p-a-t[:,None]*ab,axis=1)-(r1+(r2-r1)*t)
    return f
def loft(ys,cx,hx,cz,hz,pw=2.0,cap=14):
    """ellipses stacked along the height; ys are sheet rows from top to bottom"""
    Y=py(*ys);cx,hx,cz,hz=[np.array(a,float)[::-1] for a in(cx,hx,cz,hz)]
    def f(p):
        y=p[:,1];c,h,d,e=ip(y,Y,cx),ip(y,Y,hx),ip(y,Y,cz),ip(y,Y,hz)
        k=((np.abs(p[:,0]-c)/h)**pw+(np.abs(p[:,2]-d)/e)**pw)**(1/pw);r=(k-1)*np.minimum(h,e)
        return -smin(smin(-r,Y[-1]-y,cap),y-Y[0],cap)
    return f
def U(k,*F):
    def f(p):
        d=F[0](p)
        for g in F[1:]:d=smin(d,g(p),k)
        return d
    return f
P=lambda row:G-row
def mir(f):return lambda p:f(p*[-1,1,1])
def mesh(f,lo,hi,res,tris):
    lo,hi=A(*lo),A(*hi);ax=[np.arange(lo[i],hi[i]+res,res) for i in range(3)];Q=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3)
    D=np.concatenate([f(Q[i:i+300000]) for i in range(0,len(Q),300000)]).reshape([len(a) for a in ax]);v,t,_,_=marching_cubes(D,0,spacing=(res,)*3);m=trimesh.Trimesh(v+lo,t,process=True)
    if m.volume<0:m.invert()
    trimesh.smoothing.filter_taubin(m,iterations=6);v,t=np.asarray(m.vertices,np.float32),np.asarray(m.faces)
    if len(t)>tris:v,t=fs.simplify(v,t,1-tris/len(t))
    v=v.astype(float);e=.6;n=np.stack([f(v+np.eye(3)[k]*e)-f(v-np.eye(3)[k]*e) for k in range(3)],1);n/=np.linalg.norm(n,axis=1)[:,None]+1e-9;return v,t,n
# ---------------- shapes, read off the three views ----------------
torso=loft([585,620,650,680,700,730,760,800,850,900,940,970,1000,1016],[0]*14,[76,77,82,108,117,117,112,106,103,102,100,97,89,70],[-12,-14,-16,-12,-6,-2,2,7,9,4,-1,-4,-6,-6],[66,74,80,90,98,104,105,103,102,94,82,74,66,52],2.15,26)
arm=loft([664,685,705,730,760,800,850,900,940,968],[88,95,100,107,115,124,134,142,146,148],[20,35,42,45,44,44,43,41,33,23],[-20,-24,-27,-29,-30,-28,-22,-10,1,9],[20,36,43,46,47,47,47,48,45,37],2.1,20)
fingers=[cone((155,P(952),z),(150+k,P(990-abs(z-20)*.12),z+3),15,12.5) for z,k in((42,-3),(22,0),(2,0),(-17,-2))]
tips=[cone((150+k,P(988),z+3),(137+k,P(1001-abs(z-20)*.15),z+5),12.5,10.5) for z,k in((42,-3),(22,0),(2,0),(-17,-2))]
thumb=cone((132,P(926),42),(110,P(960),54),15,11.5)
def armf(p):
    d=arm(p);h=1e9*np.ones(len(p))
    for a,b in zip(fingers,tips):h=np.minimum(h,smin(a(p),b(p),5))
    return smin(smin(d,h,7),thumb(p),9)
leg=loft([930,960,1000,1050,1100,1140,1170,1203],[56,58,61,63,64,66,70,72],[36,45,49,50,49,50,49,42],[-8,-10,-12,-14,-15,-15,-14,-12],[50,58,58,54,55,57,57,50],2.15,18)
toes=[cone((x0,24,26),(x1,20,z),19,17.5) for x0,x1,z in((48,38,52),(63,62,63),(80,87,60),(95,109,46))]
def legf(p):
    d=smin(leg(p),ell((74,30,20),(53,33,50))(p),16);t=1e9*np.ones(len(p))
    for a in toes:t=np.minimum(t,a(p))
    return np.maximum(smin(d,t,8),2.-p[:,1])
tail=U(10,ell((0,P(920),-132),(45,45,42)),cone((0,P(930),-60),(0,P(924),-110),20,24))
skull=U(22,ell((0,P(470),-4),(99,99,98)),ell((0,P(432),30),(94,60,92)),ell((0,P(552),-28),(78,92,80)))
face=U(18,ell((0,P(545),28),(90,76,70)),ell((0,P(541),100),(56,42,64)),ell((26,P(567),112),(38,31,54)),ell((-26,P(567),112),(38,31,54)))
jaw=ell((0,P(600),90),(45,22,60))
def headf(p):
    d=smin(skull(p),face(p),14);d=smin(d,jaw(p),5)
    for s in(-1,1):d=-smin(-d,ell((s*47,P(486),92),(17,14,17))(p),9)   # eye sockets under the fringe
    return d
ear=loft([424,440,455,470,490,510,530,550,570,590,610,630,648,662],[80,88,94,101,108,113,118,121,122,122,120,116,110,106],[18,31,37,41,44,48,49,51,50,50,49,46,41,31],[-30,-34,-36,-36,-36,-36,-36,-35,-34,-33,-33,-32,-32,-32],[26,44,53,60,66,70,73,75,76,77,75,71,63,48],2.2,10)
PART=[] # name, verts, tris, normals, fallback, displacement
def add(name,f,lo,hi,tris,fb='curl',dis=1.,res=3.2):PART.append((name,*mesh(f,lo,hi,res,tris),fb,dis))
add('torso',torso,(-125,170,-125),(125,640,135),10500)
add('head',headf,(-125,540,-130),(125,850,195),14500)
add('ear_L',ear,(50,530,-130),(190,800,60),5600,'ear',.9)
add('arm_L',armf,(40,180,-95),(205,560,85),7200,res=2.6)
add('leg_L',legf,(-5,0,-90),(150,290,100),6200,res=2.8)
add('tail',tail,(-60,215,-190),(60,345,-30),2200)
for nm in('ear','arm','leg'):
    q=[x for x in PART if x[0]==nm+'_L'][0];PART.append((nm+'_R',q[1]*[-1,1,1],q[2][:,::-1],q[3]*[-1,1,1],q[4],q[5]))
# ---------------- atlas ----------------
AT=1536;cv2.setRNGSeed(1)
at=xatlas.Atlas()
for n,v,t,nn,_,_ in PART:at.add_mesh(v.astype(np.float32),t.astype(np.uint32),nn.astype(np.float32))
co=xatlas.ChartOptions();co.max_cost=8.;co.normal_deviation_weight=1.;po=xatlas.PackOptions();po.resolution=AT;po.padding=5;po.bilinear=True;at.generate(co,po);print('atlas',at.width,at.height,'charts',at.chart_count,at.utilization)
V=[];N=[];UV=[];F=[];PI=[];o=0
for i,(n,v,t,nn,_,_) in enumerate(PART):
    vm,ix,uv=at[i];V.append(v[vm]);N.append(nn[vm]);UV.append(uv);F.append(ix.astype(int)+o);PI.append(np.full(len(vm),i));o+=len(vm)
V,N,UV,F,PI=np.vstack(V),np.vstack(N),np.vstack(UV),np.vstack(F),np.concatenate(PI)
W=max(at.width,at.height);px=UV*[at.width,at.height]*(AT/W);UV=px/AT
TP=np.zeros((AT,AT,3),np.float32);TN=np.zeros((AT,AT,3),np.float32);TI=np.full((AT,AT),-1,np.int16)
for t in F:
    q=px[t]-.5;x0,y0=np.maximum(np.floor(q.min(0)-2),0).astype(int);x1,y1=np.minimum(np.ceil(q.max(0)+2),AT-1).astype(int);X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));a,b,c=q;d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
    if abs(d)<1e-7:continue
    w1=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d;w2=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d;w0=1-w1-w2;e=2.2/max(1.5,np.sqrt(abs(d)));core=(w0>=-1e-4)&(w1>=-1e-4)&(w2>=-1e-4);m=core|((w0>-e)&(w1>-e)&(w2>-e)&(TI[y0:y1+1,x0:x1+1]<0))
    k=np.stack([w0[m],w1[m],w2[m]],1);TP[Y[m],X[m]]=k@V[t];TN[Y[m],X[m]]=k@N[t];TI[Y[m],X[m]]=PI[t[0]]
on=TI>=0;p=TP[on].astype(float);n=TN[on].astype(float);n/=np.linalg.norm(n,axis=1)[:,None]+1e-9;part=TI[on]
# ---------------- the sheet's pictures ----------------
sat=im.max(2)-im.min(2);fg=cv2.morphologyEx((sat>60).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((7,7)));ok=cv2.erode(fg,np.ones((13,13))).astype(np.float32)
def hole(x,y,rx,ry):cv2.ellipse(ok,(int(x),int(y)),(int(rx),int(ry)),0,0,360,0,-1)
hole(232,564,30,24);hole(232,598,22,12);hole(187,486,15,14);hole(276,486,15,14);hole(534,548,18,19);hole(553,589,13,11);hole(626,485,12,13)
ok[:384,:420]=0;ok[:388,930:]=0
yy,xx=np.mgrid[0:im.shape[0],0:im.shape[1]]
ok[((yy<(376+(xx-640)*.235+10))&(xx>500)&(xx<880))]=0
ok=cv2.GaussianBlur(ok,(0,0),2.5)*(ok>0)
lum=im@np.array([.3,.59,.11],np.float32)
def blur(a,m,s):return cv2.GaussianBlur(a*m,(0,0),s)/np.maximum(cv2.GaussianBlur(m,(0,0),s),1e-3)
fm=fg.astype(np.float32);low=blur(lum,fm,16);flat=im*(np.clip(142/np.maximum(low,20),.6,2.1)**.55)[...,None]   # the drawing's large shadows are softened, its curls stay
def sm(img,x,y):return np.stack([map_coordinates(img[...,k],[y,x],order=1,mode='nearest') for k in range(3)],1) if img.ndim==3 else map_coordinates(img,[y,x],order=1,mode='nearest')
def up(img):return cv2.detailEnhance(img.clip(0,255).astype(np.uint8),sigma_s=3,sigma_r=.12).astype(np.float32)
flat=.55*flat+.45*np.clip(flat+1.1*(flat-cv2.GaussianBlur(flat,(0,0),1.6)),0,255)
def patch(x0,x1,y0,y1):   # a tile made from a clean piece of fur; its edges are blended so it repeats
    q=flat[y0:y1,x0:x1];h,w=q.shape[:2];b=18;r=q.copy()
    k=np.linspace(0,1,b)[:,None,None];r=q[:h-b].copy();r[:b]=q[h-b:]*(1-k)+q[:b]*k;k=k.transpose(1,0,2);z=r[:,:w-b].copy();z[:,:b]=r[:,w-b:]*(1-k)+r[:,:b]*k;return z
CURL,EAR=patch(150,316,735,925),patch(688,792,470,612)
def tile(T,a,b):
    h,w=T.shape[:2];return np.stack([map_coordinates(T[...,k],[np.mod(b,h),np.mod(a,w)],order=1,mode='grid-wrap') for k in range(3)],1)
# what each view can see
ZB={}
tri=V[F];ar=np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)/2;rg=np.random.default_rng(1);ix=rg.choice(len(F),2500000,p=ar/ar.sum());r=rg.random((len(ix),2));r[r.sum(1)>1]=1-r[r.sum(1)>1];Q=tri[ix,0]+(tri[ix,1]-tri[ix,0])*r[:,:1]+(tri[ix,2]-tri[ix,0])*r[:,1:]
H=520,960
def zb(a,y,d):
    B=np.full(H,-1e9);np.maximum.at(B,((a+260).astype(int).clip(0,H[0]-1),y.astype(int).clip(0,H[1]-1)),d);return B
ZB=dict(f=zb(Q[:,0],Q[:,1],Q[:,2]),b=zb(Q[:,0],Q[:,1],-Q[:,2]),s=zb(Q[:,2],Q[:,1],np.abs(Q[:,0])*1.))
def see(k,a,y,d,tol=9):return np.clip(1-(ZB[k][(a+260).astype(int).clip(0,H[0]-1),y.astype(int).clip(0,H[1]-1)]-d-tol)/6,0,1)
nm=np.array([q[0] for q in PART])[part];hd=(nm=='head');x,y,z=p.T;row=G-y
# the front picture draws the muzzle a little lower than the side one; the model sits between them
mz=np.clip((z-40)/60,0,1)*hd;rf=row+np.interp(row,[480,500,556,593,620,660],[0,2,7,6,7,0])*mz;rs=row-np.interp(row,[480,500,556,593,620,660],[0,2,8,6,8,0])*mz
def fa(v,lo,hi):t=np.clip((v-lo)/(hi-lo),0,1);return t*t*(3-2*t)
wf=fa(n[:,2],.25,.6);wb_=fa(-n[:,2],.25,.6);ws=fa(np.abs(n[:,0]),.4,.75)
wf=np.where(hd,fa(n[:,2],.12,.5),wf);ws=np.where(hd,ws*(1-.85*wf),ws*(1-wf)*(1-wb_))
xs=700-z
cf=sm(flat,x+232,rf);cb=sm(flat,1125-x,row);cs=sm(flat,xs,rs)
paper=cv2.GaussianBlur((sat<75).astype(np.float32),(0,0),1.5);clean=lambda a,b:np.clip(1-3*sm(paper,a,b),0,1)
wf=wf*clean(x+232,rf)*sm(ok,x+232,rf)*see('f',x,y,z);wb_=wb_*clean(1125-x,row)*sm(ok,1125-x,row)*see('b',x,y,-z);ws=ws*clean(xs,rs)*sm(ok,xs,rs)*see('s',z,y,np.abs(x))
an=np.abs(n)**4;an/=an.sum(1)[:,None]
def tri3(T,q=1.):return tile(T,x*q,-y*q)*an[:,2:]+tile(T,z*q,-y*q)*an[:,:1]+tile(T,x*q,z*q)*an[:,1:2]
fb=np.where(np.char.startswith(nm,'ear')[:,None],tri3(EAR),tri3(CURL))
wt=np.clip(wf+wb_+ws,0,None);w0=np.clip(1-wt,0,1)
col=(cf*wf[:,None]+cb*wb_[:,None]+cs*ws[:,None]+fb*w0[:,None])/np.maximum(wt+w0,1e-6)[:,None]
# soft contact shadows: between the legs, under the chin and ears, inside the arms
fields=dict(torso=torso,head=headf,ear_L=ear,ear_R=mir(ear),arm_L=armf,arm_R=mir(armf),leg_L=legf,leg_R=mir(legf),tail=tail)
occ=np.zeros(len(p))
for k,f in fields.items():
    m=nm!=k;d=f((p+n*9)[m]);o_=np.clip(1-d/13,0,1);back=(p[m][:,2]<-10)&((k in('head','torso'))&np.isin(nm[m],('head','torso')));occ[m]=np.maximum(occ[m],np.where(back,o_*.2,o_))
sock=np.exp(-(((np.abs(x)-46)/19)**2+((row-482)/15)**2))*hd*(z>40)
col*=(1-.42*occ)[:,None]*(1-.38*sock)[:,None]
lc=np.exp(-((row-(598-np.abs(x)*.12))/4.5)**2)*hd*(z>75)*(np.abs(x)<48);col*=(1-.45*lc)[:,None]
TEX=np.zeros((AT,AT,3),np.float32);TEX[on]=col.clip(0,255)
fl=on.astype(np.float32)
for s in(1.5,3,8,30):
    g=(cv2.GaussianBlur(fl,(0,0),s));c=cv2.GaussianBlur(TEX*fl[...,None],(0,0),s)/np.maximum(g,1e-4)[...,None];m=(fl==0)&(g>.02);TEX[m]=c[m];fl[m]=1
# ---------------- real bumps where the curls are ----------------
L=np.zeros((AT,AT),np.float32);L[on]=(col/(1-.42*occ)[:,None])@np.array([.3,.59,.11]);mo=on.astype(np.float32);hi=blur(L,mo,1.6)-blur(L,mo,9)
hv=np.clip(sm(hi.astype(np.float32),px[:,0]-.5,px[:,1]-.5)/24,-1.3,1.3)
key=np.round(V,3);_,inv=np.unique(np.c_[key,PI],axis=0,return_inverse=True);inv=inv.ravel();cnt=np.bincount(inv);hv=(np.bincount(inv,hv)/cnt)[inv]
amp=np.array([q[5] for q in PART])[PI]*5.5
amp*=np.where(np.array([q[0][:3]=='arm' for q in PART])[PI]&(V[:,1]<P(940)),.35,1)*np.where(np.array([q[0]=='head' for q in PART])[PI]&(V[:,2]>60)&(V[:,1]<P(500)),.6,1)*np.where(V[:,1]<6,.1,1)
V0=V.copy();V=V+N*(hv*amp+1.2)[:,None];V[:,1]=np.maximum(V[:,1],0)
fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);vn=np.stack([np.bincount(inv[F].ravel(),np.repeat(fn[:,k],3),minlength=inv.max()+1) for k in range(3)],1)[inv];vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-9
VN=vn*.6+N*.4;VN/=np.linalg.norm(VN,axis=1)[:,None]
# ---------------- hard parts ----------------
hard=[]   # material, verts, tris, normals, linear colours, joint
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
rgb=lambda h:np.array([int(h[i:i+2],16) for i in(0,2,4)])/255
def solid(mat,m,c,smooth=50):
    s=trimesh.graph.smooth_shade(m,angle=np.radians(smooth));v=np.asarray(s.vertices);c=c(v) if callable(c) else np.tile(c,(len(v),1));hard.append((mat,v.copy(),np.asarray(s.faces),np.array(s.vertex_normals),c,'head'))
def ball(c,r,sub=3,R=None):
    m=trimesh.creation.icosphere(sub);v=m.vertices*np.array(r);v=v@R.T if R is not None else v;return trimesh.Trimesh(v+np.array(c),m.faces,process=False)
def pic(v,a,b):return sm(im,a,b)/255
def nosec(v):return np.clip(pic(v,v[:,0]+232,(G-v[:,1])+8)*1.02,0,1)
nf=U(6,ell((0,P(551),164),(23,14,15)),ell((0,P(563),163),(13,12,14)),ell((15,P(557),160),(11,11,13)),ell((-15,P(557),160),(11,11,13)))
nv,nt,_=mesh(nf,(-32,P(585),135),(32,P(530),190),1.9,2200);nt=trimesh.Trimesh(nv,nt,process=False)
def nc(v):
    t=fa(v[:,1],P(574),P(540))[:,None];c=rgb('573531')*(1-t)+rgb('b87767')*t;g=np.exp(-(v[:,0]/2.2)**2)*(v[:,1]<P(557));return c*(1-.35*g)[:,None]
solid('Nose',nt,nc,180)
for s in(-1,1):solid('Nose',ball((s*11.5,P(561),171.5),(5,3.4,4.5),2),rgb('1c0f0e'),180)
def tc(v):return pic(v,v[:,0]*.9+232,np.clip((G-v[:,1])+6,592,605))*.6+rgb('e0707c')*.4
solid('Nose',ball((0,P(594),149),(16,9,15),2),rgb('dd6f78'),180);solid('Nose',ball((0,P(593.5),163.5),(1.1,6,1.6),1),rgb('b94f5c'),180)
EY=A(45,P(485),81)
for s in(-1,1):
    c=EY*[s,1,1];look=A(s*.26,.02,.96);look/=np.linalg.norm(look)
    def ec(v,c=c,look=look):
        d=(v-c);d/=np.linalg.norm(d,axis=1)[:,None];a=d@look;o=np.where((a>.72)[:,None],rgb('050404'),np.where((a>.42)[:,None],rgb('1d0d08'),rgb('6b3012')));return o
    solid('Eye',ball(c,(12.3,12.3,12.3),3),ec,180)
    u=np.cross([0,1,0],look);u/=np.linalg.norm(u);w=np.cross(look,u)
    for a,b,r in((-.3,.42,2.6),(.05,.45,1.5)):
        q=look+u*a+w*b;q/=np.linalg.norm(q);solid('Glint',ball(c+q*12.0,(r,r,r),1),rgb('ffffff'),180)
    # lids
    th=np.linspace(0,2*np.pi,28,endpoint=False);ring=[];tt=[]
    for i,t in enumerate(th):
        R=.80 if np.sin(t)>0 else .86;d=look*np.sqrt(1-R*R)+(u*np.cos(t)+w*np.sin(t)*.9)*R;d/=np.linalg.norm(d)
        o=d;side=np.cross(d,-u*np.sin(t)+w*np.cos(t));side/=np.linalg.norm(side)
        for k in range(5):b=k/5*2*np.pi;ring.append(c+d*12.7+(o*np.cos(b)+side*np.sin(b))*2.5)
        for k in range(5):j=(i+1)%28;q=(k+1)%5;tt+=[[i*5+k,j*5+k,j*5+q],[i*5+k,j*5+q,i*5+q]]
    lid=trimesh.Trimesh(np.array(ring),np.array(tt),process=False);lid.fix_normals();solid('Nose',lid,rgb('4a200f'),180)
# the crown, tipped back like in the side view
CR=trimesh.transformations.rotation_matrix(np.radians(-12.5),[1,0,0])[:3,:3];CC=A(0,P(388),-10)
GOLD,GD=rgb('ffbe3a'),rgb('c9700f')
def put(m):return trimesh.Trimesh(m.vertices@CR.T+CC,m.faces,process=False)
NN=128;ang=np.linspace(0,2*np.pi,NN,endpoint=False)
def top(a):
    s=a/(np.pi/4);d=np.abs(s-np.round(s))*2;big=30+46*np.clip(1-d/.94,0,1)**1.75
    t=s-.5;e=np.abs(t-np.round(t))*2;return np.maximum(big,27+20*np.clip(1-e/.26,0,1)**1.2)
rad=lambda h:73+h*.075+.0021*h*h
rows=8;vs=[];tt=[]
for a in ang:
    T=top(a)
    for side in(1,0):
        for k in range(rows):h=-6+(T+6)*(k/(rows-1));r=rad(h)+(1.5 if side else -1.9);vs.append([np.sin(a)*r,h,np.cos(a)*r])
for i in range(NN):
    j=(i+1)%NN;B=2*rows
    for k in range(rows-1):
        a,b,c,d=i*B+k,j*B+k,j*B+k+1,i*B+k+1;tt+=[[a,b,c],[a,c,d]];a,b,c,d=[q+rows for q in(a,b,c,d)];tt+=[[a,c,b],[a,d,c]]
    a,b=i*B+rows-1,j*B+rows-1;tt+=[[a,b,b+rows],[a,b+rows,a+rows]];a,b=i*B,j*B;tt+=[[a,b+rows,b],[a,a+rows,b+rows]]
band=trimesh.Trimesh(np.array(vs),np.array(tt),process=False)
def goldc(v):
    q=(v-CC)@CR;h=np.clip((q[:,1]+6)/85,0,1);a=np.arctan2(q[:,0],q[:,2]);g=.5+.5*np.sin(a*4+1)*np.cos(a*7+q[:,1]*.05);inn=np.hypot(q[:,0],q[:,2])<rad(q[:,1])-.3
    c=GD*(1-.62-.3*h)[:,None]+GOLD*(.62+.3*h)[:,None];c=c*(.72+.42*g)[:,None];c[inn]*=.72;return np.clip(c,0,1)
solid('Gold',put(band),goldc,40)
def hoop(h,r,d=0):
    R=rad(h)+d;v=[];t=[]
    for i,a in enumerate(ang[::2]):
        for k in range(5):b=k/5*2*np.pi;v.append([np.sin(a)*(R+np.cos(b)*r),h+np.sin(b)*r,np.cos(a)*(R+np.cos(b)*r)])
        j=(i+1)%(NN//2)
        for k in range(5):q=(k+1)%5;t+=[[i*5+k,j*5+k,j*5+q],[i*5+k,j*5+q,i*5+q]]
    m=trimesh.Trimesh(np.array(v),np.array(t),process=False);m.fix_normals();return m
for h,r in((-6,2.9),(-.5,1.5),(3.6,1.9)):solid('Gold',put(hoop(h,r,.6)),goldc,180)
def at_(a,h,d=0):r=rad(h)+d;return A(np.sin(a)*r,h,np.cos(a)*r)
def Ry(a):return trimesh.transformations.rotation_matrix(a,[0,1,0])[:3,:3]
def gem(a,h,w,hh,c,rim=True):
    R=Ry(a);solid('Gem',put(ball(at_(a,h,2.1),(w,hh,2.6),2,R)),lambda v:np.clip(c*(.75+.5*np.clip((v[:,1]-v[:,1].min())/(np.ptp(v[:,1])+1e-6),0,1))[:,None],0,1),35)
    if rim:solid('Gold',put(ball(at_(a,h,.8),(w+1.9,hh+1.9,2.1),2,R)),goldc,180)
for k in range(8):
    a=k*np.pi/4;solid('Gold',put(ball(at_(a,79),(7.4,7.4,7.4),2)),goldc,180);solid('Gold',put(ball(at_(a,87),(2.4,3,2.4),1)),goldc,180);solid('Gold',put(ball(at_(a,71.5),(4.4,2.2,4.4),1)),goldc,180)
    b=a+np.pi/8;solid('Gold',put(ball(at_(b,49),(4.9,4.9,4.9),2)),goldc,180);solid('Gold',put(ball(at_(b,43.5),(3,1.6,3),1)),goldc,180)
    if k%4==0:gem(a,20,6.2,9.2,rgb('c4102c'))
    else:gem(a,18,4.2,6.6,rgb('dfe6f2'))
    gem(b,15,2.5,2.5,rgb('eef2fa'),False);solid('Gold',put(ball(at_(a,41,1.2),(2.6,2.6,2),1)),goldc,180)
# ---------------- joints ----------------
JN=['torso','head','arm_L','fore_L','arm_R','fore_R','leg_L','shin_L','leg_R','shin_R']
J=dict(torso=A(0,P(930),-4),head=A(0,P(628),-16),arm_L=A(103,P(706),-27),fore_L=A(137,P(838),-22),leg_L=A(58,P(952),-10),shin_L=A(64,P(1075),-14))
for k in('arm','fore','leg','shin'):J[k+'_R']=J[k+'_L']*[-1,1,1]
def wei(name,v):
    w=np.zeros((len(v),10));i=JN.index;y=v[:,1]
    if name=='torso':t=fa(y,P(655),P(610));w[:,i('head')]=t*.85;w[:,i('torso')]=1-t*.85
    elif name=='tail':w[:,0]=1
    elif name[:3] in('ear','hea'):w[:,1]=1
    elif name[:3]=='arm':
        s=name[-1];t=fa(y,P(800),P(876));t=fa(-y,-P(800),-P(876));w[:,i('fore_'+s)]=t;w[:,i('arm_'+s)]=1-t
    else:
        s=name[-1];t=fa(-y,-P(1040),-P(1110));w[:,i('shin_'+s)]=t;w[:,i('leg_'+s)]=1-t
    return w
WT=np.zeros((len(V),10))
for i,q in enumerate(PART):m=PI==i;WT[m]=wei(q[0],V0[m])
# ---------------- write ----------------
buf=bytearray();views=[];accs=[]
def push(a,ty,ct,target=None,norm=False,mm=False):
    while len(buf)%4:buf.append(0)
    views.append({'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes,**({'target':target} if target else {})});buf.extend(a.tobytes());d={'bufferView':len(views)-1,'componentType':ct,'count':a.size if ty=='SCALAR' else len(a),'type':ty}
    if norm:d['normalized']=True
    if mm:d['min'],d['max']=a.min(0).tolist(),a.max(0).tolist()
    accs.append(d);return len(accs)-1
prims=[];mats=[];tris=0
def prim(name,v,nn,w,f,pb,uv=None,c=None,**kw):
    global tris
    v=v*S;idx=np.argsort(-w,1)[:,:4];wv=np.take_along_axis(w,idx,1);wb=np.round(wv/wv.sum(1)[:,None]*255).astype(int);wb[:,0]+=255-wb.sum(1);idx[wb==0]=0;tris+=len(f)
    q=np.zeros((len(nn),4),'i1');q[:,:3]=np.round(nn*127)
    a={'POSITION':push(v.astype('f4'),'VEC3',5126,34962,mm=True),'NORMAL':push(nn.astype('f4'),'VEC3',5126,34962),'JOINTS_0':push(idx.astype('u1'),'VEC4',5121,34962),'WEIGHTS_0':push(wb.astype('u1'),'VEC4',5121,34962,True)}
    if uv is not None:a['TEXCOORD_0']=push(uv.astype('f4'),'VEC2',5126,34962)
    if c is not None:a['COLOR_0']=push(np.c_[np.round(lin(np.clip(c,0,1))*65535),np.full(len(c),65535)].astype('u2'),'VEC4',5123,34962,True)
    big=len(v)>65535;prims.append({'attributes':a,'indices':push(f.astype('u4' if big else 'u2').ravel(),'SCALAR',5125 if big else 5123,34963),'material':len(mats)});mats.append({'name':name,'pbrMetallicRoughness':pb,**kw})
prim('Fur',V,VN,WT,F,{'metallicFactor':0,'roughnessFactor':.9,'baseColorTexture':{'index':0}},uv=UV)
hw=np.zeros((1,10));hw[0,1]=1
for mat,pb,kw in(('Nose',dict(metallicFactor=0,roughnessFactor=.42),{}),('Eye',dict(metallicFactor=0,roughnessFactor=.12),{}),('Glint',dict(metallicFactor=0,roughnessFactor=.3),{'emissiveFactor':[.85,.85,.85]}),('Gold',dict(metallicFactor=.12,roughnessFactor=.28),{}),('Gem',dict(metallicFactor=0,roughnessFactor=.1),{})):
    q=[h for h in hard if h[0]==mat];o=np.cumsum([0]+[len(h[1]) for h in q]);v=np.vstack([h[1] for h in q]);prim(mat,v,np.vstack([h[3] for h in q]),np.repeat(hw,len(v),0),np.vstack([h[2]+k for h,k in zip(q,o)]),pb,c=np.vstack([h[4] for h in q]),**kw)
e=np.frombuffer(cv2.imencode('.jpg',TEX[:,:,::-1].clip(0,255).astype(np.uint8),[1,88])[1].tobytes(),'u1')
while len(buf)%4:buf.append(0)
views.append({'buffer':0,'byteOffset':len(buf),'byteLength':len(e)});buf.extend(e.tobytes());iv=len(views)-1
par=dict(head='torso',arm_L='torso',arm_R='torso',fore_L='arm_L',fore_R='arm_R',shin_L='leg_L',shin_R='leg_R')
nodes=[{'name':k,'translation':((J[k]-(J[par[k]] if k in par else 0))*S).tolist(),**({'children':[JN.index(c) for c in par if par[c]==k]} if k in par.values() else {})} for k in JN]+[{'name':'skin_mesh','mesh':0,'skin':0}]
ib=np.stack([np.eye(4)]*10)
for i,k in enumerate(JN):ib[i,3,:3]=-J[k]*S
ia=push(ib.reshape(-1,16).astype('f4'),'MAT4',5126)
while len(buf)%4:buf.append(0)
g={'asset':{'version':'2.0','generator':'tools for Clash Island'},'scene':0,'scenes':[{'nodes':[0,6,8,10]}],'nodes':nodes,'meshes':[{'name':'poodle','primitives':prims}],'skins':[{'joints':list(range(10)),'inverseBindMatrices':ia}],'materials':mats,'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':[{'bufferView':iv,'mimeType':'image/jpeg'}],'accessors':accs,'bufferViews':views,'buffers':[{'byteLength':len(buf)}]}
js=json.dumps(g,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+bytes(buf))
hd_=A(*((J['fore_L']))) ;print('hand from elbow',((A(150,P(968),18)-J['fore_L'])*S).round(3),'tris',tris,[(h['material'],accs[h['indices']]['count']//3) for h in prims],'bytes',28+len(js)+len(buf),'height',max(V[:,1].max(),max(h[1][:,1].max() for h in hard))*S)
cv2.imwrite('atlas.png',TEX[:,:,::-1].astype(np.uint8))
