"""Button-access repair using existing ornament and lower-carrier interfaces.
Photo-based clearance envelope, not exact button measurements.
Run with the repository frame requirements installed.
"""
from pathlib import Path
import sys,json
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
import frame as f
import trimesh

# Distances along the button-side edge from the TOP of the tablet.
# Broad allowance around both buttons shown in the user's tape photographs.
BUTTON_FROM_TOP_START=30.0
BUTTON_FROM_TOP_END=105.0
ACCESS_OUTWARD=8.0
ACCESS_OVER_TABLET=3.0
ACCESS_FLOOR_BELOW_GLASS=0.5
# Thicker arm extends inward into existing slot clearance; outer face stays at 4.7 mm.
REPAIR_HOOK_T=1.6
REPAIR_HOOK_U=3.1
REPAIR_HOOK_BARB=.35
REPAIR_ROOT_FLARE=.15
SLOT_WIDTH=6.5
SLOT_THICK=3.4
SLOT_DEPTH=4.6
# Keep existing dimensions and snap interfaces everywhere else.
EDGE='L' if f.SIDE_X<0 else 'R'
Y0=f.TAB_H/2-BUTTON_FROM_TOP_END
Y1=f.TAB_H/2-BUTTON_FROM_TOP_START
OUT=Path(__file__).resolve().parent/'print-pack'
OUT.mkdir(exist_ok=True)

print('Building existing carrier geometry',flush=True)
# Retain the original lower carrier, with its original key sockets.
_,bottom=f.build_halves()
f.DT_CLR=.10
f.LATCH_CLR=.08
top,_=f.build_halves()
# Enlarge only receiving pockets; all existing key solids stay unchanged.
for x,y,w,l in f.mounts():
 nw,nl=(SLOT_THICK,SLOT_WIDTH) if w<l else (SLOT_WIDTH,SLOT_THICK)
 pocket=f.box(x-nw/2,x+nw/2,y-nl/2,y+nl/2,-1,SLOT_DEPTH)
 top=top.cut(pocket)
top=top.clean();bottom=bottom.clean()
cut=f.edge_box(EDGE,-.05,ACCESS_OUTWARD,Y0,Y1,f.TAB_FRONT_Z-ACCESS_FLOOR_BELOW_GLASS,f.DEPTH+1)
newtop=top.cut(cut).clean()
# The button-side panel rim and any hooks inside the new access bay are removed.
# Strengthen the stems while retaining the original carrier socket positions.
f.HOOK_T=REPAIR_HOOK_T
f.HOOK_U=REPAIR_HOOK_U
f.HOOK_BARB=REPAIR_HOOK_BARB
f.HOOK_ROOT_FLARE=REPAIR_ROOT_FLARE
backcut=f.edge_box(EDGE,-ACCESS_OVER_TABLET,ACCESS_OUTWARD,Y0,Y1,-1,f.DEPTH+1)
up=f.build_panel('upper').cut(backcut).clean()
lo=f.build_panel('lower').cut(backcut).clean()
report={'status':'checked against original lower carrier; physical fit test required','access_from_top_mm':[BUTTON_FROM_TOP_START,BUTTON_FROM_TOP_END],'access_width_mm':ACCESS_OUTWARD,'parts':{}}
for name,solid,how,bed in [('03-Upper-Carrier-Keys-Buttons-Joint',newtop,None,256),('06-Upper-Back-Button-Access',up,'flip',220),('07-Lower-Back-Button-Access',lo,'flip',220)]:
 assert solid.isValid(),name
 assert len(solid.Solids())==1,(name,len(solid.Solids()))
 path=OUT/(name+'.stl')
 f.export(f.to_print(solid,how),str(path),on_bed=True)
 m=trimesh.load_mesh(path)
 assert m.is_watertight and m.is_volume,name
 assert len(m.split(only_watertight=False))==1,name
 assert max(m.extents[:2]+8)<bed,(name,m.extents)
 report['parts'][name]={'bounds_mm':m.extents.tolist(),'watertight':True,'connected':True,'volume_mm3':m.volume}
 print(name, m.extents,flush=True)
report['upper_receiver_slot_mm']=[SLOT_WIDTH,SLOT_THICK,SLOT_DEPTH]
report['dovetail_clearance_mm']=f.DT_CLR
report['latch_clearance_mm']=f.LATCH_CLR
# Cut must not reach any ornament key seats or the frame-half joining area.
assert Y0>f.SEAM_Y+f.SEAM_KEEP_ABOVE
for x,y,w,l in f.mounts():
 seat=f.box(x-w/2,x+w/2,y-l/2,y+l/2,0,f.KEY_LONG+.35)
 assert cut.intersect(seat).Volume()<1e-6
for sx in (-1,1):
 for cavity in f.keyhole_cut(sx*(f.WX+f.RING_C),f.KEYHOLE_Y):
  assert cut.intersect(cavity).Volume()<1e-6
report['keyhole_min_radial_ligament_mm']=f.WX+f.RING_C-f.KEYHOLE_CAVITY_W/2-(f.PX+ACCESS_OUTWARD)
assert report['keyhole_min_radial_ligament_mm']>=4
report['carrier_join_overlap_mm3']=newtop.intersect(bottom).Volume()
assert report['carrier_join_overlap_mm3']<.02
(OUT/'checks.json').write_text(json.dumps(report,indent=2))
report['hook_nominal_strain_percent']=100*f.hook_strain()
assert f.hook_strain()<.02
report['panel_carrier_intersections_mm3']={}
for pn,panel in [('upper',up),('lower',lo)]:
 for cn,carrier in [('upper',newtop),('lower',bottom)]:
  v=panel.intersect(carrier).Volume()
  report['panel_carrier_intersections_mm3'][pn+'_'+cn]=v
  
  if v>=.02:
   inter=panel.intersect(carrier)
   for ss in inter.Solids():
    b=ss.BoundingBox();print('COLLISION',pn,cn,ss.Volume(),(b.xmin,b.xmax,b.ymin,b.ymax,b.zmin,b.zmax),flush=True)
  assert v<.02,(pn,cn,v)
# Representative upper right slot: same socket remains on the old lower carrier.
region=f.edge_box('R',-2,11,54,70,-1,f.DEPTH+1)
socket=newtop.intersect(region).clean()
clip=up.intersect(region).clean()
for name,solid,how in [('00-Test-Socket',socket,None),('00-Test-Clip',clip,'flip')]:
 path=OUT/(name+'.stl');f.export(f.to_print(solid,how),str(path),on_bed=True)
 m=trimesh.load_mesh(path);assert m.is_volume and len(m.split())==1
 report['parts'][name]={'bounds_mm':m.extents.tolist(),'watertight':True,'connected':True,'volume_mm3':m.volume}
(OUT/'checks.json').write_text(json.dumps(report,indent=2))
# Small real joint pair, preserving dovetail, latch and seated mating geometry.
region=f.box(f.PX-.5,f.OX+1,f.SEAM_Y-8,f.SEAM_Y+f.DT_LEN+2,-1,f.DEPTH+1)
for name,solid in [('00-Joint-Upper',newtop.intersect(region).clean()),('00-Joint-Lower',bottom.intersect(region).clean())]:
 path=OUT/(name+'.stl');f.export(f.to_print(solid,None),str(path),on_bed=True)
 m=trimesh.load_mesh(path);assert m.is_volume and len(m.split())==1
 report['parts'][name]={'bounds_mm':m.extents.tolist(),'watertight':True,'connected':True}
# Three blind test slots, left-to-right increasing size, with raised index dots.
coupon=f.box(0,42,0,12,0,4)
for i,(w,t) in enumerate([(6.2,3.2),(6.5,3.4),(6.8,3.6)]):
 x=7+14*i;coupon=coupon.cut(f.box(x-w/2,x+w/2,5-t/2,5+t/2,-1,2.6))
 for j in range(i+1):coupon=coupon.fuse(f.cyl_z(x+(j-i/2)*2,10,4,4.5,.5))
f.export(coupon.clean(),str(OUT/'00-Key-Slot-Test.stl'),on_bed=True)
report['slot_test_order']=['1 dot: 6.2 x 3.2','2 dots: 6.5 x 3.4 (new upper carrier only)','3 dots: 6.8 x 3.6']
(OUT/'checks.json').write_text(json.dumps(report,indent=2))
report['retained_parts']=['original lower carrier','four original ornaments','original keys']
(OUT/'checks.json').write_text(json.dumps(report,indent=2))
print('Minimal repair checked against ORIGINAL lower carrier',flush=True)
