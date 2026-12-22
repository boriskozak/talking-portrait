"""Additional fit coupon cut directly from the unchanged B2 carrier."""
from ornament import *
def get(n):
    m=tm.load(ASM/(n+'.stl'))
    return solid(m.vertices,m.faces)
def build():
 xc=WX+RING_C
 block=md.Manifold.cube((20,32,DEPTH+2)).translate((xc-10,KEYHOLE_Y-7,-1))
 save(get('frame_top')^block,'test_wall_keyhole')
 # Reproduce the frame's 1 mm bezel pads in the camera coupon.
 xa,xb=sorted([SIDE_X*(WX-.1),SIDE_X*(OX+.1)])
 sample=get('frame_top')^md.Manifold.cube((xb-xa,28,DEPTH+2)).translate((xa,CAM_Y-14,-1))
 x0,x1=sorted([SIDE_X*(WX+3.5),SIDE_X*(WX+TAB_BEZEL-.2)])
 for y in (CAM_Y-13.5,CAM_Y+10):
  sample+=md.Manifold.cube((x1-x0,3.5,STANDOFF+.01)).translate((x0,y,LIP_BACK_Z-.01))
 save(sample,'camera_seat')
if __name__=='__main__':build()
