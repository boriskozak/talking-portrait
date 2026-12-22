from pathlib import Path
import sys,json,importlib.util,trimesh as tm,numpy as np
sys.path.insert(0,str(Path('Light-Frame/Source').resolve()))
import frame as new
spec=importlib.util.spec_from_file_location('old_frame',Path('original/Ruby-All-Silk-0.2mm/Source/frame.py'));old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
# B-rep comparison protects exact geometry around fit features.
nt,nb=new.build_halves();ot,ob=old.build_halves();nf=nt.fuse(nb);of=ot.fuse(ob)
removed=of.cut(nf);added=nf.cut(of)
report={'added_carrier_mm3':added.Volume(),'protected_regions':[]}
assert added.Volume()<.01
regions=[]
for x,y,w,l in new.mounts():regions.append(('ornament socket',new.box(x-w/2-1,x+w/2+1,y-l/2-1,y+l/2+1,-1,new.KEY_LONG+1.5)))
for sx in [-1,1]:
 x=sx*(new.WX+new.RING_C);h=new.KEYHOLE_CAVITY_W/2+3
 regions.append(('wall anchor',new.box(x-h,x+h,new.KEYHOLE_Y-new.KEYHOLE_ENTRY_D/2-3,new.KEYHOLE_Y+new.KEYHOLE_SLOT_L+new.KEYHOLE_CAVITY_W/2+3,-1,new.DEPTH+1)))
regions.append(('seam',new.box(-new.OX-1,new.OX+1,new.SEAM_Y-14,new.SEAM_Y+12,-1,new.DEPTH+1)))
for e,w,part in new.hook_list():
 regions.append(('panel hook seat',new.edge_box(e,new.HOOK_U-new.HOOK_BARB-new.HOOK_CLR-.5,new.HOOK_U+new.HOOK_T+new.HOOK_BARB+new.HOOK_CLR+.5,w-new.HOOK_B/2-1,w+new.HOOK_B/2+1,new.hook_geom()[0]-.6,new.DEPTH+1)))
for label,region in regions:
 v=removed.intersect(region).Volume();assert v<.02,(label,v);report['protected_regions'].append({'feature':label,'removed_mm3':v})
# Original hooks and spring contact regions must remain identical on both panels.
report['panels']=[]
for which in ['upper','lower']:
 a=new.build_panel(which);b=old.build_panel(which)
 for edge,w,panel in new.hook_list():
  if panel!=which:continue
  reg=new.edge_box(edge,new.HOOK_U-1,new.HOOK_U+new.HOOK_T+new.HOOK_BARB+1,w-new.HOOK_B/2-.5,w+new.HOOK_B/2+.5,-1,new.DEPTH+1)
  delta=a.cut(b).intersect(reg).Volume()+b.cut(a).intersect(reg).Volume();assert delta<.02,(which,edge,w,delta)
 for x,y in new.tongue_positions(which):
  reg=new.box(x-new.TONGUE_W/2-new.TONGUE_SLOT,x+new.TONGUE_W/2+new.TONGUE_SLOT,y-new.TONGUE_L/2-2,y+new.TONGUE_L/2+new.TONGUE_SLOT,-1,new.DEPTH+1)
  delta=a.cut(b).intersect(reg).Volume()+b.cut(a).intersect(reg).Volume();assert delta<.02,('spring',which,delta)
 # assembly clearance, including matching seats
 assert a.intersect(nf).Volume()<.02
 report['panels'].append({'panel':which,'hooks_and_springs_unchanged':True,'carrier_intersection_mm3':a.intersect(nf).Volume()})
for p in Path('Light-Frame/STL').glob('*.stl'):
 m=tm.load(p);assert m.is_volume and m.is_watertight and len(m.split())==1
 assert max(m.extents[:2])+8<256
report['all_four_parts_single_watertight_solids']=True
Path('Light-Frame/geometry-checks.json').write_text(json.dumps(report,indent=2))
print('Protected geometry, assembly clearance, mesh closure and bed fit passed.',flush=True)
