from pathlib import Path
import trimesh,numpy as np,json
p=Path(__file__).resolve().parent/'print-pack';d=p/'Plates-Geometry-Only';d.mkdir(exist_ok=True)
plates=[('03-Gold-Upper-Carrier',256,[('03-Upper-Carrier-Keys-Buttons-Joint',128,128,0)]),('06-PLA-Upper-Back-K1C',220,[('06-Upper-Back-Button-Access',110,110,0)]),('07-PLA-Lower-Back-K1C',220,[('07-Lower-Back-Button-Access',110,110,0)]),('00-Gold-Fit-Tests',256,[('00-Key-Slot-Test',70,70,0),('00-Joint-Upper',125,70,0),('00-Joint-Lower',170,70,0),('00-Test-Socket',210,70,0)]),('00-PLA-Snap-Test-K1C',220,[('00-Test-Clip',110,110,0)])]
plates += [('08-Gold-Seam-Band-ONE',256,[('08-Gold-Seam-Band-Optional',128,128,0)]),('08-Gold-Seam-Bands-FOUR',256,[('08-Gold-Seam-Band-Optional',x,128,0) for x in [50,102,154,206]])]
report=[]
for name,bed,items in plates:
 scene=trimesh.Scene();bounds=[]
 for i,(stem,x,y,ang) in enumerate(items):
  m=trimesh.load_mesh(p/(stem+'.stl'));m.apply_transform(trimesh.transformations.rotation_matrix(np.deg2rad(ang),[0,0,1]));m.apply_translation([x-m.bounds[:,0].mean(),y-m.bounds[:,1].mean(),-m.bounds[0,2]])
  b=m.bounds
  assert (b[0,:2]>5).all() and (b[1,:2]<bed-5).all(),(name,b)
  for a in bounds:assert not ((b[0,:2]<a[1,:2]+10).all() and (a[0,:2]<b[1,:2]+10).all()),name
  bounds.append(b);scene.add_geometry(m,node_name=f'{i+1}-{stem}',geom_name=f'{i+1}-{stem}')
 file=d/(name+'.3mf');file.write_bytes(scene.export(file_type='3mf'))
 loaded=trimesh.load(file,force='scene');assert len(loaded.geometry)==len(items) and np.allclose(loaded.bounds,scene.bounds,atol=.001)
 report.append({'plate':name,'bed_mm':bed,'parts':len(items),'geometry_only':True})
(d/'placement-checks.json').write_text(json.dumps(report,indent=2));print('Seven geometry-only plates verified')
