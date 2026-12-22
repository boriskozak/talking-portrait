#!/usr/bin/env python3
"""
Talking portrait frame for a Samsung Galaxy Tab A8 10.5 (SM-X200), portrait orientation.

Parametric CadQuery source. Every key dimension is a named variable in the
PARAMETERS block below. Run:

    python3 frame.py            # builds all parts, writes out/*.stl (print orientation)
                                # and previews/_asm/*.stl (assembly coordinates)

Coordinate system (assembly):
    X = width. Seen from the BACK, +X is to the right; seen from the FRONT, +X is on the
        viewer's LEFT (the frame is viewed looking along +Z).
    Y = height (+Y is up on the wall)
    Z = depth, Z = 0 is the front-most plane of the frame, +Z goes toward the wall.
The frame halves are printed exactly in this orientation: front face down on the bed.
"""

import math
import os
import sys

import cadquery as cq

# =============================================================================
# PARAMETERS
# =============================================================================

# ---- Tablet (verified unless marked MEASURE) --------------------------------
TAB_W = 161.9            # short side, mm (portrait width)
TAB_H = 246.8            # long side, mm (portrait height)
TAB_T = 6.9              # thickness, mm
TAB_BEZEL = 10.2         # symmetric bezel around the active area, mm
TAB_CORNER_R = 8.0       # MEASURE: body corner radius (only used for preview outline)
ACTIVE_W = TAB_W - 2 * TAB_BEZEL   # 141.5 (10.5 in, 16:10 -> 141.4 x 226.2)
ACTIVE_H = TAB_H - 2 * TAB_BEZEL   # 226.4

# Front camera: in the bezel of one LONG edge. With USB-C at the bottom it is on
# the RIGHT side when you look at the screen (per Samsung leak/manual description).
CAM_SIDE = +1            # +1 = on your RIGHT when you face the screen, -1 = on your left
CAM_INSET = 5.1          # MEASURE: tablet edge to camera lens center, mm (bezel centre)
CAM_Y = 0.0              # MEASURE: camera centre offset from tablet centre along the long edge
CAM_HOLE_D = 6.0         # hole diameter right at the glass (allows +/-1.5 mm position error)
CAM_CONE_HALF_ANGLE = 39

# Optional clearance for a small clip-on wide-angle phone lens over the camera
USE_LENS_CLEARANCE = False
LENS_D = 19.0            # MEASURE: lens barrel diameter + clearance
LENS_CLIP_W = 24.0       # MEASURE: width of the clip arm that wraps the tablet edge
LENS_CLIP_DEPTH = 6.0    # how far the clip notch goes into the pocket wall

# Side keys (power + volume) on the camera-side long edge. Position along the edge
# is NOT verified. Default assumes the keys sit near the USB end of that edge
# (Tab A7 / A8 family layout: keys at the top-right in landscape, USB on the right
# short edge). If yours are near the top, use e.g. BTN_Y0 = 55, BTN_Y1 = 118.
BTN_Y0 = -118.0          # MEASURE: lower end of key access notch (mm from tablet centre, +Y up)
BTN_Y1 = -55.0           # MEASURE: upper end of key access notch

# USB-C on the bottom short edge, centred (MEASURE x offset)
USB_X = 0.0              # MEASURE: USB-C centre offset from tablet centre
USB_POCKET_W = 34.0      # room for a right-angle USB-C plug head and the cable bend
USB_POCKET_DEPTH = 15.0  # how far below the tablet edge the plug cavity goes
CABLE_W = 9.0            # cable exit groove width on the back face
CABLE_GROOVE_DEPTH = 7.0

# Speakers: two on each short edge (top and bottom in portrait), mic top centre.
GALLERY_HALF = 68.0      # sound gallery runs |x| < this along the top and bottom pocket walls
GALLERY_DEPTH = 4.0      # recess depth into the pocket wall
GRILLE_PITCH = 6.0
GRILLE_W = 2.5
GRILLE_H = 3.0

# ---- Fit --------------------------------------------------------------------
CLR = 0.6                # clearance tablet to pocket wall, per side
WINDOW_OVERLAP = 1.0     # frame lip covers this much of the active area on every side
STANDOFF = 1.0           # pads keep the glass this far off the back of the lip
BACK_GAP = 0.8           # tablet back to inner face of back panels
PANEL_T = 3.0            # back panel thickness
REBATE_W = 7.0           # width of the ledge the back panels sit on
PANEL_CLR = 0.3          # panel to rebate clearance per side
PANEL_SPLIT_Y = 40.0     # the two back panels meet here (offset so they bridge the frame seam)

# ---- Frame moulding profile (r = distance outward from the sight edge, z = depth) --
FACE_W = 38
LIP_FRONT_Z = 5.5
LIP_T = 2.2
# Decorative fascia and press keys (mm). Sculpting details in ornament.py
RAIL_GAP = .13
KEY_WIDTH = 6.
KEY_THICK = 3.
KEY_BITE = 0.04
KEY_SHORT = 2.35
KEY_LONG = 4.
KEY_R = 23.
SIDE_STATIONS = (-96., -39., 44., 96.)
END_STATIONS = (-87., -35.,35.,87.)
MIC_Y = 15.  # MEASURE long-edge mic
MIC_SPAN = 8.
BUTTON_WEB = 3.
RELEASE_RISE = .85
ARC_SEG = 16             # polyline segments per arc

# ---- Snap-together joints (no screws, no loose pins or keys) -----------------
SEAM_Y = -20.0           # the two frame halves meet here (kept clear of the camera at y = 0)

# Sliding dovetail, integral: male tenon on the BOTTOM half, female socket in the TOP
# half. It runs along Z (front to back, upright on the bed). The socket is open at the
# back and blind at the front, so the bottom half slides in from behind and the
# socket floor stops it with the two front faces flush.
DT_U = 15
DT_ROOT_W = 10.0         # tenon width at the seam
DT_TIP_W = 14.0          # tenon width at its tip (the flare is what locks the halves)
DT_LEN = 7.0             # how far the tenon reaches into the top half
DT_Z0 = 5
DT_CLR = 0.22

# Seam latch: a flexible plate on the bottom half's seam face with a bump that clicks
# into a recess in the top half when the halves are fully seated. It is part of the
# silk frame and it prints upright (bending across the layers), so it is kept
# generous: about 1 % strain at full deflection.
LATCH_U0 = 1.05          # inner edge of the latch plate, mm outward from the pocket wall
LATCH_W = 5.2
LATCH_T = 1.2
LATCH_SLOT = 1.1         # free gap behind and beside the plate
LATCH_Z_ROOT = 1.8
LATCH_Z_TIP = 15.8
LATCH_BUMP = 0.35
LATCH_BUMP_Z0 = 11
LATCH_BUMP_Z1 = 14.1
LATCH_CLR = 0.18

# Back panel snap hooks: cantilever arms on the inner face of each panel drop into
# slots in the frame ledge; a barb on each arm catches under an undercut. Arms are on
# the panels, so print the panels in plain PLA or PETG. Arms print upright (bending
# across the layers), so strain is kept near 1 % (see hook_strain()).
HOOK_ROOT_FLARE = .55   # tapered reinforcement at each hook root
HOOK_U = 3.5             # arm inner face, mm outward from the pocket wall
HOOK_T = 1.2             # arm thickness (flex direction)
HOOK_B = 10.0
HOOK_L = 13.0
HOOK_BARB = 0.45
HOOK_FLAT = 0.6          # straight part of the barb
HOOK_RAMP_DEG = 30.0     # lead-in ramp, measured from the arm axis
HOOK_RETAIN_DEG = 40
HOOK_CLR = 0.2
PRY_DEPTH = 1.5          # pry slots reach this far below the panel's inner face
PRY_W = 12.0
PRY_POS = (("upper", 85.0), ("lower", -75.0))   # y positions, on the side away from the keys

KEYHOLE_Y = 78
KEYHOLE_ENTRY_D = 8.5    # screw head goes in here
KEYHOLE_SLOT_W = 4.2     # screw shank slides in this slot
KEYHOLE_SLOT_L = 10.0    # slot length above the entry hole
KEYHOLE_CAVITY_W = 9.0
KEYHOLE_DEPTH = 9.0      # total depth of the head cavity from the back face
KEYHOLE_LIP = 2.1        # material the screw head hooks behind

TONGUE_W = 10.0          # flex tongues in the back panels press the tablet gently
TONGUE_L = 30.0
TONGUE_SLOT = 1.5
BUMP_D = 6.0
BUMP_H = 1.0

VENT_W = 3.0
VENT_L = 24.0

# Kickstand legs (optional)
TILT_DEG = 12.0          # lean back from vertical when standing on a shelf
LEG_ATTACH = 100.0       # attach point, mm up the back from the bottom edge
LEG_ANGLE = 45.0         # angle between the leg and the back of the frame
LEG_T = 8.0              # leg thickness (x)
LEG_W = 10.0             # leg width (in its plane)
LEG_TONGUE_W = 6.0
LEG_TONGUE_L = 13
LEG_SOCKET_CLR = 0.2

BED = 256.0              # Bambu Lab P1 series build plate

# ---- Lightweight hidden structure (all dimensions mm) -----------------------
LIGHTWEIGHT = True
CARRIER_FRONT_SKIN = 0.0
CARRIER_WALL = 1.8
CARRIER_RIB = 3.0
CARRIER_RIB_PITCH = 75.0
MOUNT_BOSS_MARGIN = 2.4
MOUNT_BOSS_DEPTH = 6.4
WALL_MOUNT_MARGIN = 4.0
SEAM_KEEP_BELOW = 17.0
SEAM_KEEP_ABOVE = 16.0
LIP_FLOOR = 0.0
LIP_EDGE_WALL = 1.8
PAD_KEEP_MARGIN = 1.8
PANEL_RIM = 9.0
PANEL_SPINE = 21.0
PANEL_CROSS_RIB = 8.0

# =============================================================================
# DERIVED
# =============================================================================
WX = ACTIVE_W / 2 - WINDOW_OVERLAP          # window half width  (69.75)
WY = ACTIVE_H / 2 - WINDOW_OVERLAP          # window half height (112.2)
POCKET_R = TAB_BEZEL + CLR + WINDOW_OVERLAP # sight edge to pocket wall (11.8)
PX = WX + POCKET_R                          # pocket half width  (81.55)
PY = WY + POCKET_R                          # pocket half height (124.0)
LIP_BACK_Z = LIP_FRONT_Z + LIP_T            # 12.5
TAB_FRONT_Z = LIP_BACK_Z + STANDOFF         # 13.5
TAB_BACK_Z = TAB_FRONT_Z + TAB_T            # 20.4
PANEL_IN_Z = TAB_BACK_Z + BACK_GAP          # 21.2
DEPTH = PANEL_IN_Z + PANEL_T                # carrier only
OX = WX + FACE_W                            # outer half width
OY = WY + FACE_W                            # outer half height
REB_R = POCKET_R + REBATE_W                 # sight edge to outer edge of rebate
RING_C = (REB_R + FACE_W) / 2               # centre of the full-depth ring zone (r)
SIDE_X = -CAM_SIDE                          # x sign of the camera / key side (front-right = -X)
CAM_X = SIDE_X * (TAB_W / 2 - CAM_INSET)


# =============================================================================
# HELPERS
# =============================================================================
def V(*p):
    return cq.Vector(*p)


def prism(points, vec):
    """Extrude a planar polygon (list of 3D points) along vec."""
    w = cq.Wire.makePolygon([V(*p) for p in points], close=True)
    f = cq.Face.makeFromWires(w)
    return cq.Solid.extrudeLinear(f, V(*vec))


def box(x0, x1, y0, y1, z0, z1):
    return cq.Solid.makeBox(x1 - x0, y1 - y0, z1 - z0, V(x0, y0, z0))


def cyl_z(x, y, z0, z1, d):
    return cq.Solid.makeCylinder(d / 2, z1 - z0, V(x, y, z0), V(0, 0, 1))


def cyl_y(x, y0, y1, z, d):
    return cq.Solid.makeCylinder(d / 2, y1 - y0, V(x, y0, z), V(0, 1, 0))


def arc(cx, cz, r, a0, a1, n=ARC_SEG):
    """Points along an arc in the (r, z) profile plane, angles in degrees, a0 excluded."""
    pts = []
    for i in range(1, n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def fuse_all(base, tools):
    if not tools:
        return base
    return base.fuse(*tools).clean()


def cut_all(base, tools):
    if not tools:
        return base
    return base.cut(*tools).clean()


def mirror_x(shape):
    return shape.mirror("YZ")


def mirror_y(shape):
    return shape.mirror("XZ")


# =============================================================================
# MOULDING PROFILE (r, z)
# =============================================================================
def profile_points():
    # Flat foundation for face-up artwork. Rear rebate locates both panels.
    return [(0,0),(FACE_W,0),(FACE_W,DEPTH),(REB_R,DEPTH),(REB_R,PANEL_IN_Z),
            (POCKET_R,PANEL_IN_Z),(POCKET_R,LIP_BACK_Z),(0,LIP_BACK_Z)]

def mounts():
    for sign in (-1,1):
        for y in SIDE_STATIONS:
            yield (sign*(WX+KEY_R),y,KEY_THICK,KEY_WIDTH)
        for x in END_STATIONS:
            yield (x,sign*(WY+KEY_R),KEY_WIDTH,KEY_THICK)

def side_solid(a, b, prof):
    """One mitred side, built for the bottom edge: window edge at y = -b, half length a."""
    L = a + FACE_W + 1.0
    pts = [(-L, -(b + r), z) for (r, z) in prof]
    s = prism(pts, (2 * L, 0, 0))
    miter = prism(
        [(-a, -b, -1), (a, -b, -1), (a + FACE_W, -b - FACE_W, -1), (-a - FACE_W, -b - FACE_W, -1)],
        (0, 0, DEPTH + 2),
    )
    return s.intersect(miter)


def rotz(shape, deg):
    return shape.rotate(V(0, 0, 0), V(0, 0, 1), deg)


# =============================================================================
# FRAME
# =============================================================================
def build_frame():
    prof = profile_points()
    bottom = side_solid(WX, WY, prof)
    top = rotz(side_solid(WX, WY, prof), 180)
    right = rotz(side_solid(WY, WX, prof), 90)
    left = rotz(side_solid(WY, WX, prof), -90)
    frame = bottom.fuse(top, right, left).clean()

    # --- standoff pads on the back of the lip (touch the bezel glass only) ---
    pads = []
    r0, r1 = 3.5, TAB_BEZEL - 0.2   # radial extent from the sight edge
    for y in (-85, -30, 30, 85):
        for sx in (-1, 1):
            x0, x1 = (WX + r0, WX + r1)
            if sx < 0:
                x0, x1 = -x1, -x0
            pads.append(box(x0, x1, y - 4, y + 4, LIP_BACK_Z - 0.01, TAB_FRONT_Z))
    for x in (-45, 45):
        for sy in (-1, 1):
            y0, y1 = (WY + r0, WY + r1)
            if sy < 0:
                y0, y1 = -y1, -y0
            pads.append(box(x - 4, x + 4, y0, y1, LIP_BACK_Z - 0.01, TAB_FRONT_Z))
    frame = fuse_all(frame, pads)

    cuts = []
    # --- front camera: flared hole through the lip and face ---
    for x,y,w,l in mounts():
        cuts.append(box(x-w/2,x+w/2,y-l/2,y+l/2,-1,KEY_LONG+.35))
    # Mic inlet to long edge, open at rear. Keep away from hooks.
    cuts.append(edge_box('L' if SIDE_X<0 else 'R',-.2,FACE_W,MIC_Y-MIC_SPAN/2,MIC_Y+MIC_SPAN/2,TAB_FRONT_Z-.3,DEPTH+1))
    h = TAB_FRONT_Z + 1.0
    r_top = CAM_HOLE_D / 2 + h * math.tan(math.radians(CAM_CONE_HALF_ANGLE))
    cuts.append(cq.Solid.makeCone(CAM_HOLE_D / 2, r_top, h, V(CAM_X, CAM_Y, TAB_FRONT_Z), V(0, 0, -1)))
    if USE_LENS_CLEARANCE:
        cuts.append(cyl_z(CAM_X, CAM_Y, -1, TAB_FRONT_Z, LENS_D))
        xs = SIDE_X * (PX - 0.05)
        xe = SIDE_X * (PX + LENS_CLIP_DEPTH)
        cuts.append(box(min(xs, xe), max(xs, xe), CAM_Y - LENS_CLIP_W / 2,
                        CAM_Y + LENS_CLIP_W / 2, LIP_BACK_Z, DEPTH + 1))

    # --- sound galleries along the top and bottom pocket walls, 45 deg roof ---
    def gallery(sign):
        rr = [(POCKET_R - 0.05, LIP_BACK_Z), (POCKET_R + GALLERY_DEPTH, LIP_BACK_Z),
              (POCKET_R + GALLERY_DEPTH, TAB_BACK_Z - GALLERY_DEPTH),
              (POCKET_R - 0.05, TAB_BACK_Z + 0.05)]
        pts = [(-GALLERY_HALF, sign * (WY + r), z) for r, z in rr]
        return prism(pts, (2 * GALLERY_HALF, 0, 0))
    cuts += [gallery(-1), gallery(+1)]

    # grille slots from the galleries out through the top and bottom outer faces
    gz0 = TAB_FRONT_Z
    n = int((GALLERY_HALF - 4) // GRILLE_PITCH)
    for i in range(-n, n + 1):
        x = i * GRILLE_PITCH
        for sign in (-1, 1):
            if sign < 0 and abs(x - USB_X) < USB_POCKET_W / 2 + 3:
                continue
            y_in = PY + GALLERY_DEPTH - 1.0
            y0, y1 = (y_in, OY + 1) if sign > 0 else (-OY - 1, -y_in)
            cuts.append(box(x - GRILLE_W / 2, x + GRILLE_W / 2, y0, y1, gz0, gz0 + GRILLE_H))

    # --- USB-C plug cavity + cable groove (bottom) ---
    cuts.append(box(USB_X - USB_POCKET_W / 2, USB_X + USB_POCKET_W / 2,
                    -PY - USB_POCKET_DEPTH, -PY + 0.05, TAB_FRONT_Z - 0.5, DEPTH + 1))
    cuts.append(box(USB_X - CABLE_W / 2, USB_X + CABLE_W / 2, -OY - 1, -PY - USB_POCKET_DEPTH + 1,
                    DEPTH - CABLE_GROOVE_DEPTH, DEPTH + 1))

    # --- side key access notch (camera side), open to the back ---
    xa, xb = PX - 0.05, OX - BUTTON_WEB
    if SIDE_X < 0:
        xa, xb = -xb, -xa
    cuts.append(box(xa, xb, BTN_Y0, BTN_Y1, TAB_FRONT_Z - 0.5, DEPTH + 1))

    # --- snap hook slots + undercut windows in the ledge, and pry slots ---
    for h in hook_list():
        cuts += hook_frame_cuts(*h[:2])
    for panel, y in PRY_POS:
        sx = -SIDE_X
        xa, xb = PX + REBATE_W - 2.0, PX + REBATE_W + 4.0
        if sx < 0:
            xa, xb = -xb, -xa
        cuts.append(box(xa, xb, y - PRY_W / 2, y + PRY_W / 2, PANEL_IN_Z - PRY_DEPTH, DEPTH + 1))

    # --- keyholes in the side bars ---
    for sx in (-1, 1):
        cuts += keyhole_cut(sx * (WX + RING_C), KEYHOLE_Y)

    # --- kickstand sockets (bottom half) ---
    for sx in (-1, 1):
        cuts.append(leg_socket(sx * (WX + RING_C)))

    # --- seam: latch slots (bottom half side), latch recess + dovetail socket (top side) ---
    for sx in (-1, 1):
        cuts.append(latch_slot(sx))
        cuts.append(latch_recess(sx))
        cuts.append(socket_cutter(sx))

    frame = cut_all(frame, cuts)
    if LIGHTWEIGHT:
        frame = lighten_carrier(frame)
    return frame


def lighten_carrier(shape):
    """Rear-open cells leave a continuous face, perimeter walls and transverse ribs.
    Protect the original wall anchors, seam joints, mounting sockets and pry seats.
    No roof is added over a cell: all pockets print open upward, without support.
    """
    z0=CARRIER_FRONT_SKIN if CARRIER_FRONT_SKIN > 0 else -0.1
    cells=[]
    def intervals(a,b):
        n=max(1,math.ceil((b-a)/CARRIER_RIB_PITCH))
        pitch=(b-a)/n
        return [(a+i*pitch+CARRIER_RIB/2,a+(i+1)*pitch-CARRIER_RIB/2) for i in range(n)]
    for sign in [-1,1]:
        xa,xb=WX+REB_R+CARRIER_WALL,OX-CARRIER_WALL
        if sign<0:xa,xb=-xb,-xa
        for ya,yb in intervals(-OY+CARRIER_WALL,OY-CARRIER_WALL):
            cells.append(box(xa,xb,ya,yb,z0,DEPTH+1))
        ya,yb=WY+REB_R+CARRIER_WALL,OY-CARRIER_WALL
        if sign<0:ya,yb=-yb,-ya
        for xa,xb in intervals(-OX+CARRIER_WALL,OX-CARRIER_WALL):
            cells.append(box(xa,xb,ya,yb,z0,DEPTH+1))
    # Shallow upward-open pockets between bezel pads, retaining the inner sight
    # edge and pocket wall. Contact pads keep full-height bases.
    for sign in [-1,1]:
        xa,xb=WX+LIP_EDGE_WALL,PX-LIP_EDGE_WALL
        if sign<0:xa,xb=-xb,-xa
        cells.append(box(xa,xb,-WY,WY,LIP_FLOOR if LIP_FLOOR > 0 else -0.1,LIP_BACK_Z+.01))
        ya,yb=WY+LIP_EDGE_WALL,PY-LIP_EDGE_WALL
        if sign<0:ya,yb=-yb,-ya
        cells.append(box(-WX,WX,ya,yb,LIP_FLOOR if LIP_FLOOR > 0 else -0.1,LIP_BACK_Z+.01))
    cutter=fuse_all(cells[0],cells[1:])
    keep=[]
    for y in [-85,-30,30,85]:
        for sx in [-1,1]:
            xa,xb=WX, PX+1
            if sx<0:xa,xb=-xb,-xa
            keep.append(box(xa,xb,y-4-PAD_KEEP_MARGIN,y+4+PAD_KEEP_MARGIN,-1,DEPTH+1))
    for x in [-45,45]:
        for sy in [-1,1]:
            ya,yb=WY,PY+1
            if sy<0:ya,yb=-yb,-ya
            keep.append(box(x-4-PAD_KEEP_MARGIN,x+4+PAD_KEEP_MARGIN,ya,yb,-1,DEPTH+1))
    # Preserve the camera throat and its surrounding lip.
    keep.append(box(CAM_X-12,CAM_X+12,CAM_Y-12,CAM_Y+12,-1,DEPTH+1))
    for x,y,w,l in mounts():
        m=MOUNT_BOSS_MARGIN
        keep.append(box(x-w/2-m,x+w/2+m,y-l/2-m,y+l/2+m,-1,MOUNT_BOSS_DEPTH))
    for sx in [-1,1]:
        x=sx*(WX+RING_C);hw=KEYHOLE_CAVITY_W/2+WALL_MOUNT_MARGIN
        keep.append(box(x-hw,x+hw,KEYHOLE_Y-KEYHOLE_ENTRY_D/2-WALL_MOUNT_MARGIN,
            KEYHOLE_Y+KEYHOLE_SLOT_L+KEYHOLE_CAVITY_W/2+WALL_MOUNT_MARGIN,-1,DEPTH+1))
    keep.append(box(-OX-1,OX+1,SEAM_Y-SEAM_KEEP_BELOW,SEAM_Y+SEAM_KEEP_ABOVE,-1,DEPTH+1))
    for panel,y in PRY_POS:
        sx=-SIDE_X;xa,xb=PX+REBATE_W-3,OX+1
        if sx<0:xa,xb=-xb,-xa
        keep.append(box(xa,xb,y-PRY_W/2-2,y+PRY_W/2+2,PANEL_IN_Z-PRY_DEPTH-2,DEPTH+1))
    # Preserve the original lower accessory socket zones as well.
    for sx in [-1,1]:
        x=sx*(WX+RING_C)
        keep.append(box(x-7,x+7,-OY-1,-PY+2,-1,DEPTH+1))
    cutter=cut_all(cutter,keep)
    return shape.cut(cutter).clean()


def panel_windows(which):
    """Large through-windows with a perimeter, spring spines and transverse ribs."""
    x0,x1,y0,y1=panel_extent(which)
    window=box(x0+PANEL_RIM,x1-PANEL_RIM,y0+PANEL_RIM,y1-PANEL_RIM,PANEL_IN_Z-1,DEPTH+1)
    keep=[]
    for tx in sorted(set(x for x,y in tongue_positions(which))):
        keep.append(box(tx-PANEL_SPINE/2,tx+PANEL_SPINE/2,y0-1,y1+1,PANEL_IN_Z-2,DEPTH+2))
    centers=[(y0+y1)/2] if which=='upper' else [SEAM_Y,-85.0]
    for y in centers:
        keep.append(box(x0-1,x1+1,y-PANEL_CROSS_RIB/2,y+PANEL_CROSS_RIB/2,PANEL_IN_Z-2,DEPTH+2))
    return [cut_all(window,keep)]


def keyhole_cut(x, y):
    d = DEPTH
    c = []
    c.append(cyl_z(x, y, d - KEYHOLE_DEPTH, d + 1, KEYHOLE_ENTRY_D))
    c.append(box(x - KEYHOLE_SLOT_W / 2, x + KEYHOLE_SLOT_W / 2, y, y + KEYHOLE_SLOT_L,
                 d - KEYHOLE_DEPTH, d + 1))
    y0 = y - KEYHOLE_ENTRY_D / 2
    y1 = y + KEYHOLE_SLOT_L + KEYHOLE_CAVITY_W / 2
    hw = KEYHOLE_CAVITY_W / 2
    sw = KEYHOLE_SLOT_W / 2
    z_roof_top = d - KEYHOLE_LIP
    z_roof_bot = z_roof_top - (hw - sw)        # 45 deg roof, prints without support
    sec = [(x - hw, d - KEYHOLE_DEPTH), (x + hw, d - KEYHOLE_DEPTH), (x + hw, z_roof_bot),
           (x + sw, z_roof_top), (x - sw, z_roof_top), (x - hw, z_roof_bot)]
    c.append(prism([(px, y0, pz) for px, pz in sec], (0, y1 - y0, 0)))
    return c


# ---- seam joint: sliding dovetail + latch ------------------------------------
def _xs(sx, u0, u1):
    """X range for a band u0..u1 measured outward from the pocket wall on side sx."""
    a, b = PX + u0, PX + u1
    return (a, b) if sx > 0 else (-b, -a)


def dovetail(sx, clr, z0, z1):
    """Dovetail solid (tenon when clr = 0, socket cutter when clr > 0) on side sx."""
    xc = sx * (PX + DT_U)
    r = DT_ROOT_W / 2 + clr
    t = DT_TIP_W / 2 + clr
    y0 = SEAM_Y - (0.6 if clr == 0 else 0.0)
    y1 = SEAM_Y + DT_LEN + clr
    # extend the root flanks 0.6 mm into the bottom half for a clean fuse
    k = (t - r) / (DT_LEN + clr)
    r0 = r - k * (SEAM_Y - y0)
    pts = [(xc - r0, y0), (xc + r0, y0), (xc + t, y1), (xc - t, y1)]
    return prism([(x, y, z0) for x, y in pts], (0, 0, z1 - z0))


def dovetail_wedge(sx, offset):
    """Everything in front of the 45 deg plane z = DT_Z0 + offset + (y - SEAM_Y). The
    tenon's front end follows this plane so it is not a flat overhang when printed."""
    xc = sx * (PX + DT_U)
    hw = DT_TIP_W / 2 + 2
    y0, y1 = SEAM_Y - 3, SEAM_Y + DT_LEN + 3
    z0 = DT_Z0 + offset
    sec = [(y0, -5), (y1, -5), (y1, z0 + (y1 - SEAM_Y)), (y0, z0 + (y0 - SEAM_Y))]
    return prism([(xc - hw, y, z) for y, z in sec], (2 * hw, 0, 0))


def socket_cutter(sx):
    s = dovetail(sx, DT_CLR, DT_Z0 - 2, DEPTH + 1)
    return s.cut(dovetail_wedge(sx, -DT_CLR * math.sqrt(2)))


def tenon(sx):
    t = dovetail(sx, 0.0, DT_Z0 - 1, DEPTH).cut(dovetail_wedge(sx, 0.0))
    xa, xb = _xs(sx, -1, REBATE_W)            # stay out of the panel rebate
    return t.cut(box(xa, xb, SEAM_Y - 5, SEAM_Y + DT_LEN + 5, PANEL_IN_Z, DEPTH + 1))


def latch_slot(sx):
    xa, xb = _xs(sx, 0.0, LATCH_U0 + LATCH_W + LATCH_SLOT)
    return box(xa, xb, SEAM_Y - LATCH_T - LATCH_SLOT, SEAM_Y, LATCH_Z_ROOT, DEPTH + 1)


def latch_plate(sx):
    xa, xb = _xs(sx, LATCH_U0, LATCH_U0 + LATCH_W)
    plate = box(xa, xb, SEAM_Y - LATCH_T, SEAM_Y, LATCH_Z_ROOT - 0.5, LATCH_Z_TIP)
    ba, bb = _xs(sx, LATCH_U0 + 0.6, LATCH_U0 + LATCH_W - 0.6)
    h = LATCH_BUMP
    sec = [(SEAM_Y - 0.01, LATCH_BUMP_Z0), (SEAM_Y + 0.1, LATCH_BUMP_Z0),
           (SEAM_Y + h, LATCH_BUMP_Z0 + h - 0.1), (SEAM_Y + h, LATCH_BUMP_Z1),
           (SEAM_Y - 0.01, LATCH_BUMP_Z1 + RELEASE_RISE)]
    bump = prism([(ba, y, z) for y, z in sec], (bb - ba, 0, 0))
    return plate.fuse(bump)


def latch_recess(sx):
    ba, bb = _xs(sx, LATCH_U0 + 0.6 - LATCH_CLR, LATCH_U0 + LATCH_W - 0.6 + LATCH_CLR)
    return box(ba, bb, SEAM_Y, SEAM_Y + LATCH_BUMP + LATCH_CLR,
               LATCH_BUMP_Z0 - LATCH_CLR, LATCH_BUMP_Z1 + RELEASE_RISE + LATCH_CLR)


def latch_strain():
    L = (LATCH_BUMP_Z0 + LATCH_BUMP_Z1) / 2 - LATCH_Z_ROOT
    return 1.5 * LATCH_T * LATCH_BUMP / L ** 2


# ---- back panel snap hooks ------------------------------------------------------
def hook_list():
    """(edge, position along edge, panel). L = -X side bar, R = +X, T = top, B = bottom."""
    key_side = "L" if SIDE_X < 0 else "R"
    other = "R" if key_side == "L" else "L"
    hooks = [("T", -76.0, "upper"), ("T", 76.0, "upper"),
             ("L", 62.0, "upper"), ("R", 62.0, "upper"), ("L", 108.0, "upper"), ("R", 108.0, "upper"),
             ("B", -76.0, "lower"), ("B", 76.0, "lower"),
             ("L", 26.0, "lower"), ("R", 26.0, "lower"),
             ("L", -45.0, "lower"), ("R", -45.0, "lower"),
             (other, -100.0, "lower")]
    out = []
    for e, w, p in hooks:
        if e == key_side and BTN_Y0 - HOOK_B < w < BTN_Y1 + HOOK_B:
            continue                      # no ledge where the key notch is
        out.append((e, w, p))
    return out


def _edge_map(edge):
    """Returns f(u, w) -> (x, y) and the unit vector along w."""
    if edge == "R":
        return (lambda u, w: (PX + u, w)), (0, 1, 0)
    if edge == "L":
        return (lambda u, w: (-PX - u, w)), (0, 1, 0)
    if edge == "T":
        return (lambda u, w: (w, PY + u)), (1, 0, 0)
    return (lambda u, w: (w, -PY - u)), (1, 0, 0)


def edge_prism(edge, uz_pts, w0, w1):
    f, d = _edge_map(edge)
    pts = [(*f(u, w0), z) for u, z in uz_pts]
    L = w1 - w0
    return prism(pts, (d[0] * L, d[1] * L, 0))


def edge_box(edge, u0, u1, w0, w1, z0, z1):
    return edge_prism(edge, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], w0, w1)


def hook_geom():
    z_tip = PANEL_IN_Z - HOOK_L
    a = HOOK_U + HOOK_T                       # arm outer face
    z_rt = z_tip + (HOOK_BARB - 0.1) / math.tan(math.radians(HOOK_RAMP_DEG))
    z_ft = z_rt + HOOK_FLAT
    z_r = z_ft + HOOK_BARB * math.tan(math.radians(HOOK_RETAIN_DEG))
    return z_tip, a, z_rt, z_ft, z_r


def hook_strain():
    z_tip, a, z_rt, z_ft, z_r = hook_geom()
    L = PANEL_IN_Z - HOOK_ROOT_FLARE - (z_rt + z_r) / 2
    return 1.5 * HOOK_T * HOOK_BARB / L ** 2


def hook_solid(edge, w):
    z_tip, a, z_rt, z_ft, z_r = hook_geom()
    w0, w1 = w - HOOK_B / 2, w + HOOK_B / 2
    arm = edge_box(edge, HOOK_U, a, w0, w1, z_tip, PANEL_IN_Z + 0.5)
    barb = edge_prism(edge, [(a - 0.01, z_tip), (a + 0.1, z_tip), (a + HOOK_BARB, z_rt),
                             (a + HOOK_BARB, z_ft), (a - 0.01, z_r)], w0, w1)
    g=HOOK_ROOT_FLARE
    roots=edge_prism(edge,[(HOOK_U-g,PANEL_IN_Z+.01),(HOOK_U,PANEL_IN_Z-g),
            (a,PANEL_IN_Z-g),(a+g,PANEL_IN_Z+.01)],w0,w1)
    return arm.fuse(barb,roots)


def hook_frame_cuts(edge, w):
    z_tip, a, z_rt, z_ft, z_r = hook_geom()
    c = HOOK_CLR
    w0, w1 = w - HOOK_B / 2 - c, w + HOOK_B / 2 + c
    zb = z_tip - 0.6
    slot = edge_box(edge, HOOK_U - HOOK_BARB - c, a + c, w0, w1, zb, DEPTH + 1)
    tr = math.tan(math.radians(HOOK_RETAIN_DEG))
    u_in, u_out = a + c - 0.01, a + HOOK_BARB + c
    top = z_r + c
    window = edge_prism(edge, [(u_in, zb), (u_out, zb), (u_out, top - (u_out - a) * tr),
                               (u_in, top - (u_in - a) * tr)], w0, w1)
    g=HOOK_ROOT_FLARE
    relief=edge_prism(edge,[(HOOK_U-g-c,PANEL_IN_Z+c),(HOOK_U-c,PANEL_IN_Z-g-c),
             (a+c,PANEL_IN_Z-g-c),(a+g+c,PANEL_IN_Z+c)],w0,w1)
    return [slot, window, relief]


# ---- kickstand geometry (in the YZ plane of the side bar) --------------------
def leg_frame_geom():
    g = math.radians(LEG_ANGLE)
    t = math.radians(TILT_DEG)
    A = (-OY + LEG_ATTACH, DEPTH)
    d = (-math.cos(g), math.sin(g))     # leg direction, out of the frame
    n = (math.sin(g), math.cos(g))      # perpendicular, in the YZ plane
    B = (-OY, DEPTH)                    # bottom back edge rests on the shelf
    e = (math.sin(t), math.cos(t))      # shelf direction in frame coordinates
    return A, d, n, B, e


def _line_hit(P, dvec, Q, evec):
    """P + s*dvec == Q + u*evec -> s"""
    det = dvec[0] * (-evec[1]) - dvec[1] * (-evec[0])
    rx, ry = Q[0] - P[0], Q[1] - P[1]
    s = (rx * (-evec[1]) - ry * (-evec[0])) / det
    return s


def leg_polygons(clearance=0.0):
    """Returns (body_pts, tongue_pts) as (y, z) lists in frame coordinates."""
    A, d, n, B, e = leg_frame_geom()
    body = []
    for w in (-LEG_W / 2, LEG_W / 2):
        P = (A[0] + w * n[0], A[1] + w * n[1])
        s_back = -(P[1] - DEPTH) / d[1]          # hits the back plane
        s_shelf = _line_hit(P, d, B, e)
        body.append(((P[0] + s_back * d[0], P[1] + s_back * d[1]),
                     (P[0] + s_shelf * d[0], P[1] + s_shelf * d[1])))
    body_pts = [body[0][0], body[0][1], body[1][1], body[1][0]]
    tw = LEG_TONGUE_W / 2 + clearance
    tl = LEG_TONGUE_L + clearance
    tongue = []
    for w in (-tw, tw):
        P = (A[0] + w * n[0], A[1] + w * n[1])
        s_back = -(P[1] - DEPTH) / d[1]
        tongue.append(((P[0] + (s_back + 1.0) * d[0], P[1] + (s_back + 1.0) * d[1]),
                       (P[0] + (s_back - tl) * d[0], P[1] + (s_back - tl) * d[1])))
    tongue_pts = [tongue[0][0], tongue[0][1], tongue[1][1], tongue[1][0]]
    return body_pts, tongue_pts


def leg_socket(xc):
    _, tongue = leg_polygons(LEG_SOCKET_CLR)
    hx = LEG_T / 2 + LEG_SOCKET_CLR
    return prism([(xc - hx, y, z) for y, z in tongue], (2 * hx, 0, 0))


def build_leg(xc):
    body, tongue = leg_polygons(0.0)
    hx = LEG_T / 2
    b = prism([(xc - hx, y, z) for y, z in body], (2 * hx, 0, 0))
    t = prism([(xc - hx, y, z) for y, z in tongue], (2 * hx, 0, 0))
    return b.fuse(t).clean()


# =============================================================================
# BACK PANELS
# =============================================================================
def panel_extent(which):
    x0, x1 = -(PX + REBATE_W - PANEL_CLR), PX + REBATE_W - PANEL_CLR
    ytop = PY + REBATE_W - PANEL_CLR
    if which == "upper":
        return x0, x1, PANEL_SPLIT_Y + PANEL_CLR / 2, ytop
    return x0, x1, -ytop, PANEL_SPLIT_Y - PANEL_CLR / 2


def tongue_positions(which):
    if which == "upper":
        return [(-45, 85), (45, 85)]
    return [(-45, -85), (45, -85), (-45, -5), (45, -5)]


def build_panel(which):
    x0, x1, y0, y1 = panel_extent(which)
    p = box(x0, x1, y0, y1, PANEL_IN_Z, DEPTH)
    cuts, adds = [], []
    if y0 < BTN_Y1 and y1 > BTN_Y0:
        cuts.append(edge_box("L" if SIDE_X<0 else "R",-3,REBATE_W+1,BTN_Y0,BTN_Y1,PANEL_IN_Z-1,DEPTH+1))
    if USE_LENS_CLEARANCE and y0 < CAM_Y < y1:
        cuts.append(edge_box("L" if SIDE_X<0 else "R",-LENS_D,REBATE_W+1,CAM_Y-LENS_CLIP_W/2,CAM_Y+LENS_CLIP_W/2,PANEL_IN_Z-1,DEPTH+1))
    # snap hooks on the inner face, near the panel edges
    for edge, w, panel in hook_list():
        if panel == which:
            adds.append(hook_solid(edge, w))
    # flex tongues with a bump that presses the tablet
    tz = []
    for (tx, ty) in tongue_positions(which):
        s = TONGUE_SLOT
        base = ty - TONGUE_L / 2
        tip = ty + TONGUE_L / 2
        cuts.append(box(tx - TONGUE_W / 2 - s, tx - TONGUE_W / 2, base, tip + s, PANEL_IN_Z - 1, DEPTH + 1))
        cuts.append(box(tx + TONGUE_W / 2, tx + TONGUE_W / 2 + s, base, tip + s, PANEL_IN_Z - 1, DEPTH + 1))
        cuts.append(box(tx - TONGUE_W / 2 - s, tx + TONGUE_W / 2 + s, tip, tip + s, PANEL_IN_Z - 1, DEPTH + 1))
        adds.append(cyl_z(tx, tip - BUMP_D / 2 - 0.5, PANEL_IN_Z - BUMP_H, PANEL_IN_Z + 0.01, BUMP_D))
        tz.append((tx - TONGUE_W / 2 - s - 4, tx + TONGUE_W / 2 + s + 4, base - 4, tip + s + 4))
    if LIGHTWEIGHT:
        cuts += panel_windows(which)
    else:
        # vent slots, skipping tongues and the panel margin
        vx0, vx1 = -PX + 6, PX - 6                    # only where the tablet is behind the panel
        vy0, vy1 = max(y0 + 5, -PY + 8), min(y1 - 5, PY - 8)
        ncol = int((vx1 - vx0 - VENT_W) // 9.0) + 1
        off = (vx1 - vx0 - VENT_W - (ncol - 1) * 9.0) / 2
        xs = [vx0 + off + VENT_W / 2 + i * 9.0 for i in range(ncol)]
        nrow = int((vy1 - vy0 - VENT_L) // (VENT_L + 6)) + 1
        offy = (vy1 - vy0 - VENT_L - (nrow - 1) * (VENT_L + 6)) / 2
        ys = [vy0 + offy + VENT_L / 2 + j * (VENT_L + 6) for j in range(nrow)]
        for x in xs:
            for y in ys:
                bx = (x - VENT_W / 2, x + VENT_W / 2, y - VENT_L / 2, y + VENT_L / 2)
                if any(bx[0] < z[1] and bx[1] > z[0] and bx[2] < z[3] and bx[3] > z[2] for z in tz):
                    continue
                cuts.append(box(bx[0], bx[1], bx[2], bx[3], PANEL_IN_Z - 1, DEPTH + 1))
    # USB notch on the lower panel's bottom edge
    if which == "lower":
        cuts.append(box(USB_X - USB_POCKET_W / 2, USB_X + USB_POCKET_W / 2, y0 - 1, -PY + 1,
                        PANEL_IN_Z - 1, DEPTH + 1))
    p = fuse_all(p, adds)
    p = cut_all(p, cuts)
    return p


# =============================================================================
# SMALL PARTS
# =============================================================================
def build_halves():
    frame = build_frame()
    big = 1000
    f_top = frame.intersect(box(-big, big, SEAM_Y, big, -big, big))
    f_bot = frame.intersect(box(-big, big, -big, SEAM_Y, -big, big))
    adds = []
    for sx in (-1, 1):
        adds += [tenon(sx), latch_plate(sx)]
    f_bot = f_bot.fuse(*adds).clean()
    return f_top, f_bot


def build_snap_test(f_top, f_bot, p_lo):
    """Coupons cut from the real parts on the +X side: dovetail pair, seam latch, and
    one panel hook with its slot and undercut window (the -45 mm hook)."""
    hy = -45.0
    xa = PX - 1.5
    a = f_bot.intersect(box(xa, OX + 1, hy - 7, SEAM_Y + DT_LEN + 1, -1, DEPTH + 1))
    b = f_top.intersect(box(xa, OX + 1, SEAM_Y, SEAM_Y + 14, -1, DEPTH + 1))
    c = p_lo.intersect(box(PX - 4, PX + REBATE_W + 1, hy - 9, hy + 9, 0, DEPTH + 1))
    c = c.rotate(V(0, 0, 0), V(1, 0, 0), 180)
    out = []
    xoff = 0.0
    for s in (a, b, c):
        bb = s.BoundingBox()
        out.append(s.translate(V(xoff - bb.xmin, -bb.ymin, -bb.zmin)))
        xoff += bb.xlen + 8
    return cq.Compound.makeCompound(out)


# =============================================================================
# PREVIEW-ONLY TABLET
# =============================================================================
def build_tablet():
    body = (cq.Workplane("XY").workplane(offset=TAB_FRONT_Z)
            .rect(TAB_W, TAB_H).extrude(TAB_T).edges("|Z").fillet(TAB_CORNER_R).val())
    screen = box(-ACTIVE_W / 2, ACTIVE_W / 2, -ACTIVE_H / 2, ACTIVE_H / 2, TAB_FRONT_Z - 0.05, TAB_FRONT_Z + 0.2)
    cam = cyl_z(CAM_X, CAM_Y, TAB_FRONT_Z - 0.1, TAB_FRONT_Z + 0.2, 2.5)
    return body, screen, cam


# =============================================================================
# EXPORT
# =============================================================================
def to_print(shape, how):
    """Return shape moved into print orientation, sitting on z = 0, centred on the bed."""
    s = shape
    if how == "flip":                     # outside face of the back panel down
        s = s.rotate(V(0, 0, 0), V(1, 0, 0), 180)
    elif how == "side":                   # legs: lie on the flat 8 mm face
        s = s.rotate(V(0, 0, 0), V(0, 1, 0), 90)
    bb = s.BoundingBox()
    return s.translate(V(-(bb.xmin + bb.xmax) / 2, -(bb.ymin + bb.ymax) / 2, -bb.zmin))


def export(shape, path, on_bed=False):
    cq.exporters.export(cq.Workplane().add(shape), path, tolerance=0.03, angularTolerance=0.1)
    if on_bed:   # OCC bounding boxes are padded; snap the mesh exactly onto z = 0
        import trimesh
        m = trimesh.load(path)
        m.apply_translation([0, 0, -m.bounds[0][2]])
        m.export(path)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, "out")
    asm = os.path.join(here, "previews", "_asm")
    os.makedirs(out, exist_ok=True)
    os.makedirs(asm, exist_ok=True)

    print(f"window {2*WX:.1f} x {2*WY:.1f}, pocket {2*PX:.1f} x {2*PY:.1f}, "
          f"outer {2*OX:.1f} x {2*OY:.1f} x {DEPTH:.1f} mm")
    print(f"seam latch strain {100*latch_strain():.2f} %, panel hook strain {100*hook_strain():.2f} %")
    f_top, f_bot = build_halves()
    p_up = build_panel("upper")
    p_lo = build_panel("lower")
    legs = [build_leg(sx * (WX + RING_C)) for sx in (-1, 1)]
    for a,b in [(f_top,f_bot),(p_up,f_top),(p_lo,f_top),(p_lo,f_bot)]:
        print("Common volume mm3",a.intersect(b).Volume())
    test = build_snap_test(f_top, f_bot, p_lo)

    # assembly-coordinate meshes for previews and the interference check

    for name, s in [("frame_top", f_top), ("frame_bottom", f_bot), ("panel_upper", p_up),
                    ("panel_lower", p_lo), ("leg_left", legs[0]), ("leg_right", legs[1])]:
        export(s, os.path.join(asm, name + ".stl"))
    body, screen, cam = build_tablet()
    export(body, os.path.join(asm, "tablet_body.stl"))
    export(screen, os.path.join(asm, "tablet_screen.stl"))
    export(cam, os.path.join(asm, "tablet_cam.stl"))

    # print-orientation STLs
    parts = [
        ("frame_top", f_top, None),
        ("frame_bottom", f_bot, None),
        ("back_panel_upper", p_up, "flip"),
        ("back_panel_lower", p_lo, "flip"),
        ("kickstand_leg", legs[1], "side"),
        ("snap_test", test, None),
    ]
    xa,xb=sorted([SIDE_X*(WX-.1),SIDE_X*(OX+.1)])
    parts.append(("camera_seat", f_top.intersect(box(xa,xb,CAM_Y-14,CAM_Y+14,-1,DEPTH+1)),None))
    parts.append(("key_seat", f_top.intersect(box(WX+14,OX,36,52,-1,8)),None))
    for name, s, how in parts:
        export(to_print(s, how), os.path.join(out, name + ".stl"), on_bed=True)
        print("wrote", name)


if __name__ == "__main__":
    main()
    import ornament
    ornament.build()
    import split_test
    split_test.split()
    import extras
    extras.build()
