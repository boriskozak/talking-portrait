"""Build display-only meshes from the shipped frame. Does not change print files.
Run from any directory: python tools/assembly/build_assets.py
Requires frame requirements plus fast-simplification.
"""
from pathlib import Path
import sys, json, io, zipfile, hashlib, ast
import numpy as np
import trimesh as tm
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'frame'))
import frame as f
ornament_params={node.targets[0].id:ast.literal_eval(node.value) for node in ast.parse((ROOT/'frame/ornament.py').read_text()).body if isinstance(node,ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name) and node.targets[0].id=='RETURN_LENGTH'}
OUT=ROOT/'public/assembly'; OUT.mkdir(exist_ok=True,parents=True)
scene=tm.Scene(); report={}
def load(name):
 p=ROOT/'frame/out'/f'{name}.stl'
 if not p.exists():
  with zipfile.ZipFile(p.with_suffix('.stl.zip')) as z:raw=z.read(p.name)
 else:raw=p.read_bytes()
 m=tm.load_mesh(io.BytesIO(raw),file_type='stl')
 report[name]={'source_sha256':hashlib.sha256(raw).hexdigest(),'source_faces':len(m.faces)}
 limit=50000 if name=='end_leaf' else 22000
 if len(m.faces)>limit:m=m.simplify_quadric_decimation(face_count=limit)
 report[name]['display_faces']=len(m.faces)
 return m

def put(name,m):
 scene.add_geometry(m,node_name=name,geom_name=name)
 report[name+'_placed']={'bounds_mm':np.round(m.bounds,4).tolist()}

a=load('frame_top');a.apply_translation([0,(f.SEAM_Y+f.OY)/2,0]);put('carrier_upper',a)
a=load('frame_bottom');a.apply_translation([0,(-f.OY+f.SEAM_Y+f.DT_LEN)/2,0]);put('carrier_lower',a)
for which in ['upper','lower']:
 a=load('back_panel_'+which);x0,x1,y0,y1=f.panel_extent(which)
 T=np.eye(4);T[1,1]=-1;T[2,2]=-1;T[1,3]=(y0+y1)/2;T[2,3]=f.DEPTH
 a.apply_transform(T);put('back_'+which,a)
e=load('end_leaf');ymid=(f.FACE_W-ornament_params['RETURN_LENGTH']+f.RAIL_GAP)/2
for sign,name in [(1,'trim_top'),(-1,'trim_bottom')]:
 a=e.copy();T=np.diag([1.,float(sign),-1.,1.]);T[1,3]=sign*(f.WY+ymid);a.apply_transform(T);put(name,a)
for sign,name in [(f.SIDE_X,'camera'),(-f.SIDE_X,'plain')]:
 a=load('side_'+name);T=np.array([[0,sign,0,sign*(f.WX+f.FACE_W/2)],[sign,0,0,0],[0,0,-1,0],[0,0,0,1]],float)
 a.apply_transform(T);put('trim_'+name,a)
k=load('key')
for i,(x,y,w,l) in enumerate(f.mounts()):
 a=k.copy();t=k.extents[2]/2
 T=np.array([[0,1,0,x],[0,0,1,y-t],[1,0,0,(f.KEY_LONG-f.KEY_SHORT)/2],[0,0,0,1]],float)
 if w!=f.KEY_WIDTH:T[[0,1],:3]=T[[1,0],:3];T[0,3]=x-t;T[1,3]=y
 a.apply_transform(T);put('key_'+str(i),a)
body=tm.creation.box([f.TAB_W,f.TAB_H,f.TAB_T]);body.apply_translation([0,0,(f.TAB_FRONT_Z+f.TAB_BACK_Z)/2]);put('tablet',body)
# Front is negative Z. Display reference only: rounded edges and button details omitted.
screen=tm.creation.box([f.ACTIVE_W,f.ACTIVE_H,.04]);screen.apply_translation([0,0,f.TAB_FRONT_Z-.03]);put('screen',screen)
(OUT/'ruby-assembly.glb').write_bytes(scene.export(file_type='glb'))
metadata={'display_only':True,'frame_depth_mm':f.DEPTH,'front_z_mm':f.TAB_FRONT_Z,'camera_x_mm':f.CAM_X,'camera_y_mm':f.CAM_Y,'mounts':[list(a) for a in f.mounts()],'meshes':report}
(OUT/'mesh-provenance.json').write_text(json.dumps(metadata,indent=2)+'\n')
print('Exported',len(scene.geometry),'objects;', (OUT/'ruby-assembly.glb').stat().st_size,'bytes')
