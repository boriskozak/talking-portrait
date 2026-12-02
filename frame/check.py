#!/usr/bin/env python3
"""Check every STL in out/: watertight, volume, bounding box, fits a 256 x 256 mm bed."""
import glob
import os
import sys

import trimesh

BED = 256.0
here = os.path.dirname(os.path.abspath(__file__))
ok = True
print(f"{'file':28s} {'watertight':>10s} {'X':>7s} {'Y':>7s} {'Z':>6s} {'vol cm3':>8s} {'fits':>5s}")
for p in sorted(glob.glob(os.path.join(here, "out", "*.stl"))):
    m = trimesh.load(p)
    ext = m.bounding_box.extents
    fits = ext[0] <= BED and ext[1] <= BED and ext[2] <= BED
    wt = m.is_watertight
    ok &= fits and wt and m.is_volume
    print(f"{os.path.basename(p):28s} {str(wt):>10s} {ext[0]:7.1f} {ext[1]:7.1f} {ext[2]:6.1f} "
          f"{m.volume/1000:8.1f} {str(fits):>5s}  zmin={m.bounds[0][2]:.2f} bodies={m.body_count}")
print("ALL OK" if ok else "PROBLEMS FOUND")
sys.exit(0 if ok else 1)
