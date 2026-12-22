"""Geometry-only 3MF layouts. Import using the user's P1S nozzle and filament profile."""
from pathlib import Path
import trimesh as tm
import numpy as np
import json
from zipfile import ZipFile
import xml.etree.ElementTree as ET
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).parent
OUT=ROOT/'out'; DEST=ROOT/'plates';DEST.mkdir(exist_ok=True)
# Locations are centers in a 256 mm bed. All source STLs are in print orientation.
plates=[('01-Gold-Corners', [('end_leaf', 128, 77, 0), ('end_leaf', 128, 169, 180)]), ('02-Gold-Sides', [('side_camera', 128, 98, 0), ('side_plain', 128, 157, 0)]), ('03-Gold-Upper-Frame', [('frame_top', 128, 128, 0)]), ('04-Gold-Lower-Frame', [('frame_bottom', 128, 128, 0)]), ('05-Gold-Keys', [('key', 88, 88, 0), ('key', 108, 88, 0), ('key', 128, 88, 0), ('key', 148, 88, 0), ('key', 168, 88, 0), ('key', 88, 108, 0), ('key', 108, 108, 0), ('key', 128, 108, 0), ('key', 148, 108, 0), ('key', 168, 108, 0), ('key', 88, 128, 0), ('key', 108, 128, 0), ('key', 128, 128, 0), ('key', 148, 128, 0), ('key', 168, 128, 0), ('key', 88, 148, 0), ('key', 108, 148, 0), ('key', 128, 148, 0), ('key', 148, 148, 0), ('key', 168, 148, 0)]), ('06-Gold-Upper-Back', [('back_panel_upper', 128, 128, 0)]), ('07-Gold-Lower-Back', [('back_panel_lower', 128, 128, 0)])]
report=[]
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
for name,items in plates:
 scene=tm.Scene()
 bounds=[]
 parts=[]
 im=Image.new('RGB',(960,1130),'#f7f4eb');d=ImageDraw.Draw(im)
 d.text((35,22),name,font=ImageFont.truetype(font,32),fill='#202b33')
 d.rectangle((50,94,910,954),fill='#e1e4df',outline='#5b605f',width=3)
 for i,(stem,x,y,angle) in enumerate(items):
  m=tm.load(OUT/(stem+'.stl'))
  m.apply_transform(tm.transformations.rotation_matrix(np.deg2rad(angle),[0,0,1]))
  m.apply_translation([x-m.bounds[:,0].mean(),y-m.bounds[:,1].mean(),-m.bounds[0,2]])
  b=m.bounds.copy()
  assert (b[0,:2]>=6).all() and (b[1,:2]<=250).all()
  assert b[0,2]>=-1e-5
  for a in bounds:
   assert not ((b[0,:2]<a[1,:2]+3).all() and (a[0,:2]<b[1,:2]+3).all()),(name,stem)
  bounds.append(b)
  key=f'{i+1:02d}_{stem}'
  scene.add_geometry(m,node_name=key,geom_name=key)
  px0,py0=50+b[0,0]*860/256,954-b[1,1]*860/256
  px1,py1=50+b[1,0]*860/256,954-b[0,1]*860/256
  d.rectangle((px0,py0,px1,py1),fill='#b38c40' if 'Gold' in name else '#56616a',outline='#222222',width=2)
  d.text((px0+3,py0+3),str(i+1),font=ImageFont.truetype(font,20),fill='white')
  parts.append(dict(label=key,stl=stem+'.stl',bounds_mm=b.round(4).tolist()))
  cols=4 if len(items)>8 else 2
  d.text((50+(i%cols)*(870/cols),972+(i//cols)*25),key,font=ImageFont.truetype(font,14 if cols==4 else 16),fill='#27323a')
 p=DEST/(name+'.3mf');p.write_bytes(scene.export(file_type='3mf'))
 # Reimport and check the placed geometry bounds, volume and component count.
 r=tm.load(p,force='scene')
 assert len(r.geometry)==len(items),(name,len(r.geometry))
 assert np.allclose(r.bounds,scene.bounds,atol=.0001)
 assert all(m.is_volume for m in r.geometry.values())
 assert abs(sum(m.volume for m in r.geometry.values())-sum(m.volume for m in scene.geometry.values()))<.01
 with ZipFile(p) as z:
  model=ET.fromstring(z.read('3D/3dmodel.model'))
  assert model.attrib['unit']=='millimeter'
 im.save(DEST/(name+'.jpg'),quality=91)
 report.append(dict(plate=name,items=parts))
(DEST/'placement-checks.json').write_text(json.dumps(report,indent=2))
print('Verified 7 geometry-only 3MF files, object counts, millimeter units, volumes and six-mm bed margins.')
