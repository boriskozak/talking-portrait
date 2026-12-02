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
CAM_CONE_HALF_ANGLE = 30.0   # deg, hole flares toward the room so the lens is not vignetted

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
FACE_W = 34.0            # visible moulding width
LIP_FRONT_Z = 10.5       # depth of the sight edge behind the front plane
LIP_T = 2.0              # lip thickness at the sight edge
SIGHT_BEAD_R = 1.5
SLOPE_BEAD_R = 1.2       # small bead on the 45 deg inner slope
SLOPE_BEAD_AT = 4.2      # bead centre, mm along r from the foot of the slope
REED_R = 1.0             # small groove in the flat
SCOTIA_R = 4.0           # big half-round groove
ROLL_R = 5.0             # rounded outer edge
ARC_SEG = 16             # polyline segments per arc

# ---- Joints, mounting, hardware ---------------------------------------------
PIN_D = 3.9              # printed pin diameter
PIN_HOLE_D = 4.3
PIN_LEN = 16.0
PIN_HOLE_DEPTH = 8.5     # per side
BOWTIE_L = 24.0
BOWTIE_END_W = 9.0
BOWTIE_WAIST_W = 5.0
BOWTIE_DEPTH = 8.0
BOWTIE_CLR = 0.12        # per side

SCREW_PILOT_D = 2.5      # M3 self-tapping pilot in PLA
SCREW_PILOT_DEPTH = 10.0
SCREW_CLEAR_D = 3.4
CSK_D = 6.6              # 90 deg countersink for M3 flat head

KEYHOLE_Y = 25.0         # centre of the keyhole entry hole (above the centre of mass)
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
BUMP_H = BACK_GAP + 0.5  # 0.5 mm preload

VENT_W = 3.0
VENT_L = 24.0

# Kickstand legs (optional)
TILT_DEG = 12.0          # lean back from vertical when standing on a shelf
LEG_ATTACH = 100.0       # attach point, mm up the back from the bottom edge
LEG_ANGLE = 45.0         # angle between the leg and the back of the frame
LEG_T = 8.0              # leg thickness (x)
LEG_W = 10.0             # leg width (in its plane)
LEG_TONGUE_W = 6.0
LEG_TONGUE_L = 18.0
LEG_SOCKET_CLR = 0.2

BED = 256.0              # Bambu Lab P1 series build plate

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
DEPTH = PANEL_IN_Z + PANEL_T                # 24.2 overall frame depth
OX = WX + FACE_W                            # outer half width
OY = WY + FACE_W                            # outer half height
REB_R = POCKET_R + REBATE_W                 # sight edge to outer edge of rebate
RING_C = (REB_R + FACE_W) / 2               # centre of the full-depth ring zone (r)
LEDGE_C = POCKET_R + REBATE_W / 2           # screw line on the ledge (r)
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
    """Closed cross-section of one side of the frame. r = 0 is the sight edge.

    The front face only uses flat bands that sit on the bed (z = 0), 45 deg
    slopes, and grooves narrow enough to bridge, so it prints face down with
    no supports.
    """
    b = SIGHT_BEAD_R
    p = [(0.0, LIP_FRONT_Z)]
    # sight-edge bead (convex, toward the viewer)
    p += arc(b, LIP_FRONT_Z, b, 180, 360)[:-1] + [(2 * b, LIP_FRONT_Z)]
    # 45 deg slope up to the front plane, with a small bead part way up
    slope_start_r = 2 * b
    slope_top = slope_start_r + LIP_FRONT_Z
    bc_r = slope_start_r + SLOPE_BEAD_AT
    bc = (bc_r, LIP_FRONT_Z - SLOPE_BEAD_AT)       # bead centre on the slope line
    k = SLOPE_BEAD_R / math.sqrt(2)
    p.append((bc[0] - k, bc[1] + k))
    p += arc(bc[0], bc[1], SLOPE_BEAD_R, 135, 315)
    p.append((slope_top, 0.0))
    # flat, small reed groove, flat
    reed_c = slope_top + 1.75 + REED_R
    p.append((reed_c - REED_R, 0.0))
    p += arc(reed_c, 0.0, REED_R, 180, 0)
    # flat, then the scotia (big half-round groove)
    sc_c = FACE_W - ROLL_R - 2.0 - SCOTIA_R
    p.append((sc_c - SCOTIA_R, 0.0))
    p += arc(sc_c, 0.0, SCOTIA_R, 180, 0)
    # flat to the outer roll
    # outer roll: the lower half is replaced by its 45 deg tangent so the edge
    # does not droop when printed face down
    roll_c = FACE_W - ROLL_R
    k = ROLL_R / math.sqrt(2)
    p.append((roll_c + k - (ROLL_R - k), 0.0))
    p += [(roll_c + k, ROLL_R - k)]
    p += arc(roll_c, ROLL_R, ROLL_R, 315, 360)
    # outer wall, back face with rebate, pocket wall, back of lip
    p += [
        (FACE_W, DEPTH),
        (REB_R, DEPTH),
        (REB_R, PANEL_IN_Z),
        (POCKET_R, PANEL_IN_Z),
        (POCKET_R, LIP_BACK_Z),
        (0.0, LIP_BACK_Z),
    ]
    # note: arc() for the grooves goes 180 -> 0 through +z (into the material),
    # i.e. concave toward the viewer, which is what we want.
    return p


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
    xa, xb = PX - 0.05, OX + 1
    if SIDE_X < 0:
        xa, xb = -xb, -xa
    cuts.append(box(xa, xb, BTN_Y0, BTN_Y1, TAB_FRONT_Z - 0.5, DEPTH + 1))

    # --- pilot holes for the back panel screws (on the ledge) ---
    for (x, y) in screw_positions():
        cuts.append(cyl_z(x, y, PANEL_IN_Z - SCREW_PILOT_DEPTH, PANEL_IN_Z + 0.1, SCREW_PILOT_D))

    # --- keyholes in the side bars ---
    for sx in (-1, 1):
        cuts += keyhole_cut(sx * (WX + RING_C), KEYHOLE_Y)

    # --- kickstand sockets (bottom half) ---
    for sx in (-1, 1):
        cuts.append(leg_socket(sx * (WX + RING_C)))

    # --- seam joints at y = 0: pins + bow-tie key pockets ---
    for sx in (-1, 1):
        for r in (RING_C, POCKET_R + 2.7):
            if USE_LENS_CLEARANCE and sx == SIDE_X and r < RING_C:
                continue
            cuts.append(cyl_y(sx * (WX + r), -PIN_HOLE_DEPTH, PIN_HOLE_DEPTH, 10.0, PIN_HOLE_D))
        cuts.append(bowtie_solid(sx * (WX + RING_C), 0.0, DEPTH - BOWTIE_DEPTH, DEPTH + 1, 0.0))

    frame = cut_all(frame, cuts)
    return frame


def screw_positions():
    """Screw centres on the ledge. Kept clear of galleries, notch, pins, keyholes."""
    lx = WX + LEDGE_C
    ly = WY + LEDGE_C
    pos = [(-75, ly), (75, ly), (-75, -ly), (75, -ly)]
    for y in (-100, -40, 20, 52, 100):
        for sx in (-1, 1):
            if sx == SIDE_X and BTN_Y0 - 5 < y < BTN_Y1 + 5:
                continue
            if abs(y - PANEL_SPLIT_Y) < 8:
                continue
            pos.append((sx * lx, y))
    # extra screws just past each end of the key notch, so no long edge is left loose
    for y in (BTN_Y0 - 7, BTN_Y1 + 7):
        if -PY + 3 < y < PY + 3 and abs(y - PANEL_SPLIT_Y) > 8 and abs(y) > 12 \
                and not (KEYHOLE_Y - 8 < y < KEYHOLE_Y + KEYHOLE_SLOT_L + 8) \
                and all(abs(y - py) > 12 for px, py in pos if px == SIDE_X * lx):
            pos.append((SIDE_X * lx, y))
    return pos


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


def bowtie_pts(cx, cy, shrink):
    L = BOWTIE_L / 2 - shrink
    e = BOWTIE_END_W / 2 - shrink
    w = BOWTIE_WAIST_W / 2 - shrink
    return [(cx - e, cy - L), (cx + e, cy - L), (cx + w, cy), (cx + e, cy + L), (cx - e, cy + L),
            (cx - w, cy)]


def bowtie_solid(cx, cy, z0, z1, shrink):
    return prism([(x, y, z0) for x, y in bowtie_pts(cx, cy, shrink)], (0, 0, z1 - z0))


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
    # countersunk screw holes
    for (x, y) in screw_positions():
        if y0 + 2 < y < y1 - 2:
            cuts.append(cyl_z(x, y, PANEL_IN_Z - 1, DEPTH + 1, SCREW_CLEAR_D))
            hcs = (CSK_D - SCREW_CLEAR_D) / 2
            cuts.append(cq.Solid.makeCone(SCREW_CLEAR_D / 2, CSK_D / 2 + 0.5, hcs + 0.5,
                                          V(x, y, DEPTH - hcs), V(0, 0, 1)))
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
    # vent slots, skipping tongues, screws and the panel margin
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
        cuts.append(box(USB_X - USB_POCKET_W / 2, USB_X + USB_POCKET_W / 2, y0 - 1, y0 + 4.5,
                        PANEL_IN_Z - 1, DEPTH + 1))
    p = fuse_all(p, adds)
    p = cut_all(p, cuts)
    return p


# =============================================================================
# SMALL PARTS
# =============================================================================
def build_bowtie():
    return bowtie_solid(0, 0, 0, BOWTIE_DEPTH - 0.2, BOWTIE_CLR)


def build_pin():
    c = 0.5
    pts = [(0, 0), (PIN_D / 2 - c, 0), (PIN_D / 2, c), (PIN_D / 2, PIN_LEN - c), (PIN_D / 2 - c, PIN_LEN),
           (0, PIN_LEN)]
    return cq.Workplane("XZ").polyline(pts).close().revolve(360, (0, 0, 0), (0, 1, 0)).val()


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

    frame = build_frame()
    big = 1000
    f_top = frame.intersect(box(-big, big, 0, big, -big, big))
    f_bot = frame.intersect(box(-big, big, -big, 0, -big, big))
    p_up = build_panel("upper")
    p_lo = build_panel("lower")
    legs = [build_leg(sx * (WX + RING_C)) for sx in (-1, 1)]
    bow = build_bowtie()
    pin = build_pin()

    # assembly-coordinate meshes for previews
    for name, s in [("frame_top", f_top), ("frame_bottom", f_bot), ("panel_upper", p_up),
                    ("panel_lower", p_lo), ("leg_left", legs[0]), ("leg_right", legs[1])]:
        export(s, os.path.join(asm, name + ".stl"))
    body, screen, cam = build_tablet()
    export(body, os.path.join(asm, "tablet_body.stl"))
    export(screen, os.path.join(asm, "tablet_screen.stl"))
    export(cam, os.path.join(asm, "tablet_cam.stl"))
    for i, sx in enumerate((-1, 1)):
        x = sx * (WX + RING_C)
        export(bowtie_solid(x, 0, DEPTH - BOWTIE_DEPTH, DEPTH - 0.2, BOWTIE_CLR),
               os.path.join(asm, f"bowtie_{i}.stl"))
        for j, r in enumerate((RING_C, POCKET_R + 2.7)):
            export(pin.translate(V(sx * (WX + r), -PIN_LEN / 2, 10.0)).rotate(
                V(sx * (WX + r), -PIN_LEN / 2, 10.0), V(sx * (WX + r) + 1, -PIN_LEN / 2, 10.0), -90),
                os.path.join(asm, f"pin_{i}{j}.stl"))

    # print-orientation STLs
    parts = [
        ("frame_top", f_top, None),
        ("frame_bottom", f_bot, None),
        ("back_panel_upper", p_up, "flip"),
        ("back_panel_lower", p_lo, "flip"),
        ("bowtie_key", bow, None),
        ("pin", pin, None),
        ("kickstand_leg", legs[1], "side"),
    ]
    for name, s, how in parts:
        export(to_print(s, how), os.path.join(out, name + ".stl"), on_bed=True)
        print("wrote", name)


if __name__ == "__main__":
    sys.exit(main())
