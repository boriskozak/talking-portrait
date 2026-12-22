"""Check exported B2 assembly solids and the designed camera clearance."""
from ornament import *
from itertools import combinations
import json
def get(n):
 m=tm.load(ASM/(n+'.stl'))
 assert m.is_volume
 return solid(m.vertices,m.faces)
names=['frame_top','frame_bottom','panel_upper','panel_lower','leaf1','leaf-1','side1','side-1','tablet_body']
s={n:get(n) for n in names}
report={'solid_pairs':[],'notes':['Spring preload overlaps are intentional in the rigid tablet preview.',
'Ray clearance is geometric, with an assumed optical center. Actual lens position and field of view remain unmeasured.']}
for a,b in combinations(names,2):
 v=(s[a]^s[b]).volume()
 expected=0
 if b=='tablet_body' and a.startswith('panel'):
  expected=len(tongue_positions('upper' if a.endswith('upper') else 'lower'))*math.pi*(BUMP_D/2)**2*(BUMP_H-BACK_GAP)
 assert abs(v-expected)<.02,(a,b,v,expected)
 report['solid_pairs'].append({'a':a,'b':b,'overlap_mm3':round(v,5),'expected_mm3':round(expected,5)})
print('36 assembly pairs checked. Only six intended spring preloads overlap the tablet.',flush=True)
# Probe 0-38 degree rays, from a 2.5 mm diameter aperture disk.
frame=s['frame_top']+s['frame_bottom']
art=s['side-1' if SIDE_X<0 else 'side1']
count=0
for rho in [0,1.25]:
 for az in np.linspace(0,2*np.pi,8,endpoint=False):
  origin=np.array([CAM_X+rho*np.cos(az),CAM_Y+rho*np.sin(az),TAB_FRONT_Z])
  for angle in [0,10,20,30,38]:
   for phi in np.linspace(0,2*np.pi,24,endpoint=False):
    dr=math.tan(math.radians(angle))
    end=origin+np.array([35*dr*np.cos(phi),35*dr*np.sin(phi),-35])
    assert not frame.ray_cast(origin.tolist(),end.tolist()),('carrier',origin,end)
    assert not art.ray_cast(origin.tolist(),end.tolist()),('trim',origin,end)
    count+=1
report['camera_rays']={'tested':count,'maximum_half_angle_deg':38,'assumed_aperture_diameter_mm':2.5,'blocked':0}
(ROOT/'assembly-audit.json').write_text(json.dumps(report,indent=2))
print(f'{count} camera rays clear through carrier and trim.',flush=True)
