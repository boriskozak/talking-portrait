from pathlib import Path
import sys,re,json,math
import numpy as np
sys.path.insert(0,str(Path('Light-Frame/Source').resolve()))
import frame as f

def parse(path):
 x=y=z=0.;width=.62;feature='';layer=None;rows=[]
 for line in path.read_text().splitlines():
  if line.startswith('; Z_HEIGHT:'):layer=float(line.split(':')[1])
  if line.startswith('; FEATURE:'):feature=line.split(':',1)[1].strip()
  if line.startswith('; LINE_WIDTH:'):width=float(line.split(':')[1])
  if line.startswith(('G0 ','G1 ')):
   p={a:float(b) for a,b in re.findall(r'([XYZE])(-?(?:\d+(?:\.\d*)?|\.\d+))',line)}
   nx=p.get('X',x);ny=p.get('Y',y);z=p.get('Z',z)
   if layer and p.get('E',0)>0 and feature in ['Outer wall','Inner wall','Overhang wall','Floating vertical shell','Gap infill','Top surface'] and math.hypot(nx-x,ny-y)>.05:
    rows.append((layer,x,y,nx,ny,width,feature))
   x,y=nx,ny
 return rows

def inspect(rows,name,cx,cy,along,shaftz,barbz,nominal):
 levels=sorted(set(r[0] for r in rows));result={'name':name,'samples':[]}
 for kind,heights in [('shaft',shaftz),('barb',barbz)]:
  for target in heights:
   zz=min(levels,key=lambda z:abs(z-target));hits=[]
   for z,x,y,nx,ny,w,feature in rows:
    if z!=zz:continue
    # sample cross section at the center of the arm's broad dimension
    a,b=(x,nx) if along=='X' else (y,ny)
    c=cx if along=='X' else cy
    other=(y,ny) if along=='X' else (x,nx)
    center=cy if along=='X' else cx
    if min(a,b)<c<max(a,b) and abs(other[1]-other[0])<.1:
     pos=other[0]+(other[1]-other[0])*(c-a)/(b-a)
     if abs(pos-center)<2:hits.append((pos-w/2,pos+w/2,w))
   assert len(hits)>=2,(name,kind,zz,hits)
   extent=max(h[1] for h in hits)-min(h[0] for h in hits)
   if kind=='shaft':assert abs(extent-nominal)<.18,(name,zz,extent)
   else:assert extent>nominal+.15,(name,'barb missing',zz,extent)
   result['samples'].append({'kind':kind,'layer_z':zz,'crossing_wall_paths':len(hits),'printed_extent_mm':round(extent,3),'line_widths_mm':[round(h[2],3) for h in hits]})
 return result
report=[]
for which in ['upper','lower']:
 stem='06-Light-Upper-Back' if which=='upper' else '07-Light-Lower-Back'
 rows=parse(Path('light-slices')/stem/'plate_1.gcode')
 x0,x1,y0,y1=f.panel_extent(which);yc=(y0+y1)/2
 for edge,w,panel in f.hook_list():
  if panel!=which:continue
  coord,_=f._edge_map(edge);x,y=coord(f.HOOK_U+f.HOOK_T/2,w)
  report.append(inspect(rows,f'{which}-{edge}-{w}',x+128,-y+yc+126,'X' if edge in ['T','B'] else 'Y',[4,8,12],[14.9],f.HOOK_T))
# Carrier latch coordinates, including the official P1S 0x2 extruder offset.
_,bottom=f.build_halves();bb=bottom.BoundingBox();yc=(bb.ymin+bb.ymax)/2
rows=parse(Path('light-slices/04-Light-Lower-Frame/plate_1.gcode'))
for sx in [-1,1]:
 xa,xb=f._xs(sx,f.LATCH_U0,f.LATCH_U0+f.LATCH_W)
 report.append(inspect(rows,f'latch-{sx}',(xa+xb)/2+128,f.SEAM_Y-f.LATCH_T/2-yc+126,'X',[4,8,10],[12,13],f.LATCH_T))
print('Passed:',len(report),'hooks and latches; sampled shafts have two walls and barbs remain wider.',flush=True)
Path('Light-Frame/hook-toolpath-checks.json').write_text(json.dumps(report,indent=2))
