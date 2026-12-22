"""Face-up gilded relief. Coordinates u along rail, r from image outwards."""
from frame import *
import numpy as np
import manifold3d as md
import trimesh as tm
from scipy.spatial import cKDTree
from pathlib import Path
ROOT=Path(__file__).parent
OUT=ROOT/'out'
ASM=ROOT/'previews'/'_asm'
GRID=.145
ERROR=.018
PEARL_PITCH=2.6
PEARL_RADIUS=1.11
LEAF_HEIGHT=2.85
GROUND=1.35
COVE=2.15
CREST=6.7
PALM_WIDTH=12.
PALM_LENGTH=29.
KEY_END_CLEAR=.14
KEY_SLOT=4.45
KEY_END_WALL=.68
SAMPLE_LENGTH=74.
RETURN_LENGTH=36.
def solid(v,f):
    a=md.Manifold(md.Mesh(np.array(v,np.float32),np.array(f,np.uint32)))
    assert a.status()==md.Error.NoError,a.status()
    return a
def mint(a):
    m=a.to_mesh()
    return tm.Trimesh(m.vert_properties[:,:3],m.tri_verts,process=False)
def dome(x):
    return np.sqrt(np.clip(1-x*x,0,1))
def plume(x,y,paths):
    # Cubic ribs with tapered curled tips. Use signed distance across the midrib
    # for a high folding edge, lower opposite edge and swept vein.
    out=np.zeros_like(x)
    t=np.linspace(0,1,340)
    basis=np.stack([(1-t)**3,3*t*(1-t)**2,3*t*t*(1-t),t**3],1)
    for pts,width,rise in paths:
        b=basis@np.asarray(pts)
        low=b.min(0)-width*1.3; high=b.max(0)+width*1.3
        k=(x>low[0])&(x<high[0])&(y>low[1])&(y<high[1])
        if not k.any():continue
        p=np.stack((x[k],y[k]),1)
        d,i=cKDTree(b).query(p)
        vec=np.gradient(b,axis=0)[i]
        off=p-b[i]
        side=np.sign(vec[:,0]*off[:,1]-vec[:,1]*off[:,0])
        f=t[i]
        s=np.sin(np.pi*f)
        w=width*(.024+s**.67*(.48+.97*f))
        v=d*side/w
        vein=.29*np.exp(-((v+.16)*w/.28)**2)
        fold=.86+.13*np.sin(4*v+.35)+.07*np.cos(8*v)
        cap=(.19+.81*s**.55)*(1+.12*f)
        h=rise*cap*dome(v)*(fold-vein)
        out[k]=np.maximum(out[k],h)
    return out

# Curved primary stems, returning scrolls and finger-like secondary lobes.
SPRAY=[
 ([(3,3),(6,20),(-16,29),(-29,22)],4.05,3.5),
 ([(-10,21),(-25,29),(-36,17),(-26,15)],2.85,3.05),
 ([(-26,15),(-23,14),(-23,19),(-26,18)],1.82,2.35),
 ([(-6,20),(-12,28),(-26,32),(-32,24)],2.45,2.62),
 ([(3,5),(-4,17),(-16,11),(-21,19)],3.1,2.94),
 ([(-3,12),(-10,13),(-17,7),(-22,13)],2.08,2.3),
 ([(3,4),(-3,12),(-9,6),(-14,8)],1.8,2.55),
 ([(5,5),(10,23),(-4,34),(-16,29)],3.7,3.75),
 ([(2,19),(-3,28),(-13,25),(-19,32)],2.35,2.9),
 ([(3,18),(9,27),(-3,36),(-9,33)],2.45,2.84),
 ([(6,5),(16,16),(11,33),(2,31)],3.58,3.65),
 ([(9,14),(13,22),(1,26),(6,31)],2.05,3.45),
 ([(8,8),(20,18),(18,32),(11,34)],3.05,3.35),
 ([(12,13),(24,18),(21,30),(18,28)],2.8,3.48),
 ([(16,16),(23,19),(27,32),(21,33)],2.14,2.83),
 ([(18,17),(27,20),(32,29),(26,31)],2.22,3.02)]
PALMS=[
 ([(0,22),(7,28),(20,30),(29,21)],3.25,2.82),
 ([(6,25),(15,33),(24,31),(26,27)],1.75,2.38),
 ([(10,25),(22,26),(25,15),(20,17)],2.48,2.9),
 ([(5,22),(16,24),(14,14),(22,12)],2.38,2.64),
 ([(3,22),(8,20),(13,13),(14,8)],1.96,2.6),
 ([(1,24),(7,29),(14,34),(18,31)],1.96,2.6)]
def relief(u,r,end):
    # One continuous field across the horizontal and vertical print seams
    a=np.abs(u)
    x,y=(a-WX,r) if end else (r,a-WY)
    q=np.maximum(x,y)*38/FACE_W
    along=np.where(x>=y,WY+y,WX+x)
    z=GROUND+np.interp(q,[0,1,3.8,4.6,5.5,7,10,14,18,22,26,29,31,32,33,35,37,38],
        [0,.55,.55,.12,1.35,.86,1.65,2.35,2.6,COVE,1.95,2,2.6,1.4,2.5,2.6,2,.55])
    z+=1.22*dome(np.hypot((along+PEARL_PITCH/2)%PEARL_PITCH-PEARL_PITCH/2,q-2.37)/PEARL_RADIUS)
    z+=.68*dome((q-5.45)/.77)+1.4*dome((q-34.8)/1.85)+.78*dome((q-31)/.65)
    X=x*38/FACE_W;Y=y*38/FACE_W
    lobes=np.maximum(plume(X,Y,SPRAY),plume(Y,X,SPRAY))
    main=plume(X,Y,[([(2,2),(18,12),(23,25),(34.5,34.5)],3.72,3.94)])
    lobes=np.maximum(lobes,main)
    lobes=np.maximum(lobes,3.6*dome(np.hypot(X-4.3,Y-4.3)/2.32))
    # Lower the ground under the relief, keeping sufficient roof over sockets.
    shadow=np.clip(np.minimum(X,Y)+36,0,6)/6*np.clip((q-3)/6,0,1)*np.clip((36-q)/5,0,1)
    z-=shadow*np.maximum(z-3.41,0)
    z+=lobes*LEAF_HEIGHT/2.85
    if not end:
        b=np.abs(u-CAM_Y)
        dist=np.hypot(b,r-(abs(CAM_X)-WX))
        # Gadrooned rim outside the optical clearance, applied to both side rails
        dec=plume(b*29/PALM_LENGTH,q,PALMS)
        ang=np.arctan2(b,r-(abs(CAM_X)-WX))
        dec=np.maximum(dec,(1.27+.51*np.cos(20*ang))*dome((dist-16.35)/1.6))
        dec=np.maximum(dec,1.5*dome((dist-14.48)/.67))
        dec=np.maximum(dec,2.55*dome(np.hypot(b,q-24)/2.5))
        z+=dec*np.clip((q-1)/3,0,1)
        z=np.where(dist<14,z-(z-1.85)*np.clip((14-dist)/2.6,0,1),z)
    return np.minimum(CREST,z)
def skin(end):
    h=OX if end else WY+.12
    u=np.linspace(-h,h,1+2*int(h/GRID))
    r=np.linspace(0,FACE_W,1+int(FACE_W/GRID))
    U,R=np.meshgrid(u,r)
    z=relief(U,R,end)
    v=np.c_[U.ravel(),R.ravel(),z.ravel()]
    I=np.arange(U.size).reshape(U.shape)
    p=I[:-1,:-1].ravel(); n=len(u)
    f=np.vstack([np.c_[p,p+1,p+n],np.c_[p+1,p+n+1,p+n]])
    edge=np.r_[I[0,:-1],I[:-1,-1],I[-1,:0:-1],I[:0:-1,0]]
    b=np.arange(len(edge))+len(v); c=np.roll(b,-1)
    f=np.vstack([f,np.c_[edge,b,c],np.c_[edge,c,np.roll(edge,-1)],np.c_[c,b,np.full(len(b),b[-1]+1)]])
    v=np.vstack([v,np.c_[v[edge,:2],b*0],[0,FACE_W/2,0]])
    a=solid(v,f).simplify(ERROR)
    for x in END_STATIONS if end else SIDE_STATIONS:
        a-=md.Manifold.cube((KEY_WIDTH,KEY_THICK,KEY_SHORT+.46)).translate((x-KEY_WIDTH/2,KEY_R-KEY_THICK/2,-.2))
    return a
def save(a,name,folder=OUT):
    m=mint(a)
    if folder==OUT: m.apply_translation([-m.bounds[:,0].mean(),-m.bounds[:,1].mean(),-m.bounds[0,2]])
    m.export(str(folder/(name+'.stl')))
def peg(bite=KEY_BITE):
    # Solid double-taper key. No thin spring rails. Two gentle interference
    # zones retain the key, with a waist at the mating plane.
    w=KEY_WIDTH/2; l=KEY_LONG+KEY_SHORT
    p=[(0,w-.35),(.5,w-.1),(KEY_SHORT-.4,w+bite/2),(KEY_SHORT,w-.02),
       (KEY_SHORT+.4,w+bite/2),(l-.65,w-.1),(l,w-.35)]
    ring=[(x,-y) for x,y in p]+p[::-1]
    return md.CrossSection([ring]).extrude(KEY_THICK-KEY_END_CLEAR)
def build():
    e=skin(True); s=skin(False)
    # Carry each spray round the corner. Join the two height fields with
    # a narrow lap in the solid and split only on the undecorated sweep.
    cut=WY-RETURN_LENGTH
    wing=s^md.Manifold.cube((RETURN_LENGTH+1,FACE_W+2,12)).translate((cut+RAIL_GAP,-1,-1))
    for sign in [-1,1]:
        e+=wing.transform([[0,sign,0,sign*WX],[1,0,0,-WY],[0,0,1,0]])
    s=s^md.Manifold.cube((2*(cut-RAIL_GAP),FACE_W+2,12)).translate((-cut+RAIL_GAP,-1,-1))
    save(e,'end_leaf')
    # A face-up part may only rotate, never reflect, when turned toward the room.
    # u goes down on the viewer's right and up on the viewer's left.
    def handed(part,sign):
        return part.mirror((1,0,0)) if sign<0 else part
    save(handed(s,-SIDE_X),'side_plain')
    h=TAB_FRONT_Z+CREST+1
    cone=md.Manifold.cylinder(h,CAM_HOLE_D/2,CAM_HOLE_D/2+h*math.tan(math.radians(CAM_CONE_HALF_ANGLE)),96).translate((CAM_Y,abs(CAM_X)-WX,-TAB_FRONT_Z))
    if USE_LENS_CLEARANCE:
        cone+=md.Manifold.cylinder(h,LENS_D/2,LENS_D/2,96).translate((CAM_Y,abs(CAM_X)-WX,-TAB_FRONT_Z))
    cam=s-cone
    save(handed(cam,SIDE_X),'side_camera')
    save(handed(cam^md.Manifold.cube((28,FACE_W+2,12)).translate((CAM_Y-14,-1,-1)),SIDE_X),'camera_trim')
    save(e^md.Manifold.cube((SAMPLE_LENGTH,FACE_W+RETURN_LENGTH+2,12)).translate((OX-SAMPLE_LENGTH,-RETURN_LENGTH-1,-1)),'leaf_sample')
    for name,d in [('key',KEY_BITE)]: save(peg(d),name)
    for sign in [-1,1]:
        save(e.transform([[1,0,0,0],[0,sign,0,sign*WY],[0,0,-1,0]]),'leaf'+str(sign),ASM)
        a=cam if sign==SIDE_X else s
        save(a.transform([[0,sign,0,sign*WX],[1,0,0,0],[0,0,-1,0]]),'side'+str(sign),ASM)
if __name__=='__main__': build()
