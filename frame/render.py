#!/usr/bin/env python3
"""Render preview PNGs from previews/_asm/*.stl (run frame.py first). Uses VTK offscreen."""
import math
import os
import sys

import numpy as np
import vtk
from vtk.util import numpy_support

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frame as F  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ASM = os.path.join(HERE, "previews", "_asm")
PRE = os.path.join(HERE, "previews")

GOLD = (0.83, 0.66, 0.28)
PANEL = (0.16, 0.14, 0.13)
TABLET = (0.12, 0.12, 0.13)
KEY = (0.55, 0.42, 0.20)


EDGES = []   # feature-edge actors get collected here when edges=True


def edge_actor(src, offset):
    fe = vtk.vtkFeatureEdges()
    fe.SetInputConnection(src)
    fe.BoundaryEdgesOn()
    fe.FeatureEdgesOn()
    fe.SetFeatureAngle(40)
    fe.ManifoldEdgesOff()
    fe.NonManifoldEdgesOff()
    fe.ColoringOff()
    m = vtk.vtkPolyDataMapper()
    m.SetInputConnection(fe.GetOutputPort())
    m.SetResolveCoincidentTopologyToPolygonOffset()
    a = vtk.vtkActor()
    a.SetMapper(m)
    a.GetProperty().SetColor(0.25, 0.17, 0.05)
    a.GetProperty().SetLineWidth(1.2)
    a.GetProperty().SetLighting(False)
    a.SetPosition(*offset)
    return a


def actor(name, color, offset=(0, 0, 0), opacity=1.0, spec=0.5, edges=False):
    r = vtk.vtkSTLReader()
    r.SetFileName(os.path.join(ASM, name + ".stl"))
    n = vtk.vtkPolyDataNormals()
    n.SetInputConnection(r.GetOutputPort())
    n.SetFeatureAngle(35)
    m = vtk.vtkPolyDataMapper()
    m.SetInputConnection(n.GetOutputPort())
    a = vtk.vtkActor()
    a.SetMapper(m)
    p = a.GetProperty()
    p.SetColor(*color)
    p.SetSpecular(spec)
    p.SetSpecularPower(30)
    p.SetDiffuse(0.8)
    p.SetAmbient(0.18)
    p.SetOpacity(opacity)
    a.SetPosition(*offset)
    if edges:
        return [a, edge_actor(r.GetOutputPort(), offset)]
    return a


def painting_texture(w=400, h=640):
    """Procedural stand-in for the animated oil painting (dark varnish, warm figure)."""
    y, x = np.mgrid[0:h, 0:w]
    u = (x - w / 2) / (w / 2)
    v = (y - h * 0.55) / (h / 2)
    rng = np.random.default_rng(1)
    base = np.stack([0.18 + 0 * u, 0.12 + 0 * u, 0.07 + 0 * u], -1)
    fig = np.exp(-((u / 0.45) ** 2 + (v / 0.55) ** 2) * 2.0)
    head = np.exp(-((u / 0.22) ** 2 + ((v - 0.45) / 0.2) ** 2) * 2.5)
    warm = np.array([0.75, 0.52, 0.30])
    img = base + (fig[..., None] * 0.35 + head[..., None] * 0.45) * warm
    img *= 1 - 0.45 * (u ** 2 + ((y - h / 2) / (h / 2)) ** 2)[..., None] ** 1.2
    img += rng.normal(0, 0.015, img.shape)
    img = np.clip(img, 0, 1)
    arr = (img[::-1] * 255).astype(np.uint8).reshape(-1, 3)
    vimg = vtk.vtkImageData()
    vimg.SetDimensions(w, h, 1)
    vimg.GetPointData().SetScalars(numpy_support.numpy_to_vtk(arr, deep=True))
    t = vtk.vtkTexture()
    t.SetInputData(vimg)
    t.InterpolateOn()
    return t


def screen_actor(offset=(0, 0, 0)):
    p = vtk.vtkPlaneSource()
    hw, hh = F.ACTIVE_W / 2, F.ACTIVE_H / 2
    z = F.TAB_FRONT_Z - 0.06
    p.SetOrigin(-hw, -hh, z)
    p.SetPoint1(hw, -hh, z)
    p.SetPoint2(-hw, hh, z)
    m = vtk.vtkPolyDataMapper()
    m.SetInputConnection(p.GetOutputPort())
    a = vtk.vtkActor()
    a.SetMapper(m)
    a.SetTexture(painting_texture())
    a.GetProperty().SetAmbient(0.9)
    a.GetProperty().SetDiffuse(0.2)
    a.SetPosition(*offset)
    return a


def outline_actor(z, color=(0.9, 0.1, 0.1), width=3):
    """Tablet outline (rounded rectangle) as a line loop at depth z."""
    pts = vtk.vtkPoints()
    hw, hh, r = F.TAB_W / 2, F.TAB_H / 2, F.TAB_CORNER_R
    centers = [(hw - r, hh - r, 0), (-hw + r, hh - r, 90), (-hw + r, -hh + r, 180), (hw - r, -hh + r, 270)]
    for cx, cy, a0 in centers:
        for i in range(10):
            a = math.radians(a0 + 9 * i)
            pts.InsertNextPoint(cx + r * math.cos(a), cy + r * math.sin(a), z)
    n = pts.GetNumberOfPoints()
    lines = vtk.vtkCellArray()
    lines.InsertNextCell(n + 1)
    for i in range(n + 1):
        lines.InsertCellPoint(i % n)
    pd = vtk.vtkPolyData()
    pd.SetPoints(pts)
    pd.SetLines(lines)
    m = vtk.vtkPolyDataMapper()
    m.SetInputData(pd)
    a = vtk.vtkActor()
    a.SetMapper(m)
    a.GetProperty().SetColor(*color)
    a.GetProperty().SetLineWidth(width)
    a.GetProperty().SetLighting(False)
    return a


def label(text, x=0.02, y=0.95, size=22, color=(0.1, 0.1, 0.1)):
    t = vtk.vtkTextActor()
    t.SetInput(text)
    t.GetTextProperty().SetFontSize(size)
    t.GetTextProperty().SetColor(*color)
    t.SetPosition2(0.9, 0.05)
    t.GetPositionCoordinate().SetCoordinateSystemToNormalizedViewport()
    t.SetPosition(x, y)
    return t


def renderer(actors, cam_pos, focal, up, parallel=None, vp=(0, 0, 1, 1), bg=(0.93, 0.92, 0.89), text=None, zoom=1.25, reset=True):
    ren = vtk.vtkRenderer()
    ren.SetViewport(*vp)
    ren.SetBackground(*bg)
    for a in actors:
        for b in (a if isinstance(a, list) else [a]):
            ren.AddActor(b)
    if text:
        ren.AddViewProp(label(text))
    c = ren.GetActiveCamera()
    c.SetPosition(*cam_pos)
    c.SetFocalPoint(*focal)
    c.SetViewUp(*up)
    if parallel:
        c.ParallelProjectionOn()
        c.SetParallelScale(parallel)
    ren.ResetCameraClippingRange()
    if not parallel and reset:
        ren.ResetCamera()
        c.Zoom(zoom)
    elif not parallel:
        c.SetViewAngle(30)
        ren.ResetCameraClippingRange()
    k = vtk.vtkLightKit()
    k.AddLightsToRenderer(ren)
    return ren


def save(renderers, path, size):
    w = vtk.vtkRenderWindow()
    w.SetOffScreenRendering(1)
    w.SetSize(*size)
    w.SetMultiSamples(8)
    for r in renderers:
        w.AddRenderer(r)
    w.Render()
    f = vtk.vtkWindowToImageFilter()
    f.SetInput(w)
    f.Update()
    wr = vtk.vtkPNGWriter()
    wr.SetFileName(path)
    wr.SetInputConnection(f.GetOutputPort())
    wr.Write()
    print("wrote", path)


def frame_actors(offset_top=(0, 0, 0), offset_bot=(0, 0, 0), edges=False):
    return [actor("frame_top", GOLD, offset_top, spec=0.8, edges=edges),
            actor("frame_bottom", GOLD, offset_bot, spec=0.8, edges=edges)]


def main():
    D = F.DEPTH
    # 1. assembled front view
    acts = frame_actors() + [actor("tablet_body", TABLET), screen_actor()]
    r = renderer(acts, (0, 0, -900), (0, 0, 0), (0, 1, 0), parallel=160,
                 text="Assembled, front (frame 207.5 x 292.4 x 24.2 mm)")
    save([r], os.path.join(PRE, "front_assembled.png"), (900, 1100))

    # 1b. three-quarter front view
    acts = frame_actors() + [actor("tablet_body", TABLET), screen_actor()]
    r = renderer(acts, (-380, 220, -620), (0, 0, 10), (0, 1, 0), text="Assembled, three-quarter front")
    save([r], os.path.join(PRE, "front_three_quarter.png"), (1000, 1100))

    # 2. back view: left = panels on, right = panels off, red = tablet outline
    a1 = frame_actors(edges=True) + [actor("panel_upper", PANEL, edges=True),
                                     actor("panel_lower", PANEL, edges=True), outline_actor(D + 2)]
    a2 = frame_actors(edges=True) + [outline_actor(D + 2)]
    r1 = renderer(a1, (0, 0, 900), (0, 0, 0), (0, 1, 0), parallel=160, vp=(0, 0, 0.5, 1),
                  text="Back, panels on (red = tablet outline)")
    r2 = renderer(a2, (0, 0, 900), (0, 0, 0), (0, 1, 0), parallel=160, vp=(0.5, 0, 1, 1),
                  text="Back, panels off (red = tablet)")
    save([r1, r2], os.path.join(PRE, "back_view.png"), (1600, 1100))

    # 3. exploded view (from behind, three-quarter)
    e = 85
    acts = [actor("frame_top", GOLD, (0, 30, 0), spec=0.8, edges=True),
            actor("frame_bottom", GOLD, (0, -30, -40), spec=0.8, edges=True),
            actor("tablet_body", TABLET, (0, 0, e)),
            actor("panel_upper", PANEL, (0, 30, 2 * e), edges=True),
            actor("panel_lower", PANEL, (0, -30, 2 * e), edges=True),
            actor("leg_left", KEY, (-30, -30, 0.9 * e), edges=True),
            actor("leg_right", KEY, (30, -30, 0.9 * e), edges=True)]
    r = renderer(acts, (-650, 200, 820), (0, -10, 100), (0, 1, 0),
                 text="Exploded, from behind: frame halves (dovetails + latches), tablet, snap-in back panels, legs",
                 zoom=1.0)
    save([r], os.path.join(PRE, "exploded.png"), (1400, 1200))

    # detail views used for checking
    acts = frame_actors(edges=True) + [actor("tablet_body", TABLET), screen_actor()]
    r1 = renderer(acts, (F.CAM_X - 70, 40, -90), (F.CAM_X, 0, 8), (0, 1, 0), vp=(0, 0, 0.5, 1),
                  text="Camera hole (front)")
    r2 = renderer(frame_actors(edges=True), (70, -300, 160), (0, -F.PY - 8, 18), (0, 0, 1), vp=(0.5, 0, 1, 1),
                  text="Bottom, from behind: USB cavity, grille, hook slots")
    save([r1, r2], os.path.join(PRE, "detail_camera_usb.png"), (1600, 800))

    # seam joint close-ups (camera placed by hand, no auto-fit)
    xs = F.PX + F.DT_U
    r1 = renderer([actor("frame_bottom", GOLD, spec=0.6, edges=True)], (xs + 40, F.SEAM_Y + 45, 70),
                  (xs - 4, F.SEAM_Y, 12), (0, 0, 1), vp=(0, 0, 0.5, 1), reset=False,
                  text="Bottom half seam: dovetail tenon + latch plate with bump")
    r2 = renderer([actor("frame_top", GOLD, spec=0.6, edges=True)], (xs + 40, F.SEAM_Y - 45, 70),
                  (xs - 4, F.SEAM_Y, 12), (0, 0, 1), vp=(0.5, 0, 1, 1), reset=False,
                  text="Top half seam: dovetail socket (open at back) + latch recess")
    save([r1, r2], os.path.join(PRE, "detail_seam_joint.png"), (1600, 800))

    # panel hooks: inner face of the lower panel, and a hook seated in its slot (section)
    r1 = renderer([actor("panel_lower", PANEL, edges=True)], (160, -60, -120), (80, -45, 15), (0, 0, 1),
                  vp=(0, 0, 0.5, 1), text="Lower panel inner face: snap hooks, tongues, vents")
    clip = vtk.vtkPlane()
    clip.SetOrigin(0, -45, 0)
    clip.SetNormal(0, 1, 0)
    secs = []
    for nm, col in (("frame_bottom", GOLD), ("panel_lower", (0.35, 0.35, 0.4)), ("tablet_body", TABLET)):
        a = actor(nm, col, edges=False)
        a.GetMapper().AddClippingPlane(clip)
        secs.append(a)
    r2 = renderer(secs, (F.PX + 4, 60, 14), (F.PX + 4, -45, 14), (0, 0, -1), parallel=12, vp=(0.5, 0, 1, 1),
                  text="Section at a side hook: barb under the undercut (front is up)")
    save([r1, r2], os.path.join(PRE, "detail_hooks.png"), (1600, 800))

    sx = F.SIDE_X
    acts = frame_actors(edges=True) + [actor("leg_left", KEY, edges=True), actor("leg_right", KEY, edges=True)]
    r1 = renderer(acts, (sx * 520, 10, 300), (sx * 100, 10, 12), (0, 1, 0), vp=(0, 0, 0.5, 1),
                  text="Key side: notch, keyhole, legs")
    r2 = renderer([actor("frame_bottom", GOLD, spec=0.8, edges=True)], (-170, F.SEAM_Y + 110, 40),
                  (-90, F.SEAM_Y, 12), (0, 0, -1), vp=(0.5, 0, 1, 1), text="Seam face, key side")
    save([r1, r2], os.path.join(PRE, "detail_side_seam.png"), (1600, 800))


if __name__ == "__main__":
    main()
