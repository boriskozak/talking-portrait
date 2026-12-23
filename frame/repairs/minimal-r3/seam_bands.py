"""Small optional collars covering existing decorative seams, not replacement rails.
Cross-section follows the envelope of the existing relief across the join.
"""
from pathlib import Path
import sys,json
import numpy as np,trimesh,manifold3d as md
from shapely.geometry import Polygon,box
from shapely.geometry.polygon import orient
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT))
import ornament as o
OUT=Path(__file__).resolve().parent/'print-pack';OUT.mkdir(exist_ok=True)
WIDTH=6.;CLEARANCE=.15;THICKNESS=.9
# Envelope includes 2 mm extra along-rail allowance for an existing open seam.
r=np.linspace(0,o.FACE_W,761)
u=np.linspace(o.WY-o.RETURN_LENGTH-WIDTH/2-2,o.WY-o.RETURN_LENGTH+WIDTH/2+2,101)
U,R=np.meshgrid(u,r)
h=o.relief(U,R,False).max(axis=1)
base=Polygon([(0,-10),(o.FACE_W,-10)]+list(zip(r[::-1],h[::-1])))
inner=base.buffer(CLEARANCE,quad_segs=12)
outer=base.buffer(CLEARANCE+THICKNESS,quad_segs=12)
cap=outer.difference(inner).intersection(box(0,0,o.FACE_W,20))
assert cap.geom_type=='Polygon' and not cap.interiors
cap=orient(cap,sign=1.0)
solid=md.CrossSection([np.asarray(cap.exterior.coords)[:-1]]).extrude(WIDTH)
assert solid.status()==md.Error.NoError
raw=solid.to_mesh();m=trimesh.Trimesh(raw.vert_properties[:,:3],raw.tri_verts,process=True)
m.apply_translation([-m.bounds[:,0].mean(),-m.bounds[:,1].mean(),-m.bounds[0,2]])
assert m.is_volume and len(m.split())==1
m.export(OUT/'08-Gold-Seam-Band-Optional.stl')
# Envelope below the relief cannot intersect the cross-section; allowance is explicit.
assert cap.intersection(base).area<1e-8
report={'purpose':'covers existing decorative seam; does not realign mouldings','width_along_rail_mm':WIDTH,'normal_thickness_mm':THICKNESS,'nominal_clearance_mm':CLEARANCE,'bounds_mm':m.extents.tolist(),'volume_mm3':m.volume,'watertight':True,'connected':True,'physical_fit':'untested','quantity':'1 per visible seam; up to 4'}
(OUT/'seam-band-checks.json').write_text(json.dumps(report,indent=2));print(report)
