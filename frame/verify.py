from ornament import *
def mesh(p):
    m=tm.load(p)
    return solid(m.vertices,m.faces)
def depth(m,x,y):
    h=m.ray_cast((x,y,-2),(x,y,11))
    return h[0].position[2]
carriers=[mesh(ASM/(a+'.stl')) for a in ['frame_top','frame_bottom']]
arts={n:mesh(OUT/(n+'.stl')) for n in ['end_leaf','side_camera','side_plain']}
for x,y,w,l in mounts():
    c=carriers[int(y<SEAM_Y)]
    if w==KEY_WIDTH:
        a=arts['end_leaf']
        u=x;v=KEY_R-(FACE_W-RETURN_LENGTH+RAIL_GAP)/2
    elif abs(y)>WY-RETURN_LENGTH:
        a=arts['end_leaf']
        u=x;v=abs(y)-WY-(FACE_W-RETURN_LENGTH+RAIL_GAP)/2
    else:
        a=arts['side_camera' if x*SIDE_X>0 else 'side_plain']
        u=np.sign(x)*y;v=KEY_R-FACE_W/2
    for du in (-2.8,0,2.8):
        for dv in (-1.35,0,1.35):
            delta=(dv,du) if w!=KEY_WIDTH and abs(y)>WY-RETURN_LENGTH else (du,dv)
            assert depth(a,u+delta[0],v+delta[1])>=KEY_SHORT
            assert depth(c,x+(du if w==KEY_WIDTH else dv),y+(dv if w==KEY_WIDTH else du))>=KEY_LONG
print('All 16 paired mounting sockets clear at nine probe points each.')
for name in ['frame_top','frame_bottom','back_panel_lower','back_panel_upper','end_leaf','side_camera','side_plain']:
    m=tm.load(OUT/(name+'.stl'))
    q=m.triangles[(m.face_normals[:,2]<-.71)&(m.triangles_center[:,2]>.04)]
    print(name,len(q),'steep downward facets including short bridges. Max flat bridge triangle narrow extent:',round(float(max(np.min(np.ptp(t,axis=0)[:2]) for t in q if np.ptp(t[:,2])<.001)),2) if any(np.ptp(t[:,2])<.001 for t in q) else 0)
