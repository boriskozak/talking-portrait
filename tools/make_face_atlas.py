# Pack face frames (same painting, only part of the face changed) into one texture for the engine.
# Each frame becomes a crop of the head area plus a soft mask of exactly what changed, so frames layer
# over any outfit. Usage: make_face_atlas.py neutral.png out_dir label=frame.png [label=frame.png@its_own_neutral.png ...]
import sys, os, json, numpy as np
from PIL import Image, ImageFilter
neutral_path, out_dir, pairs = sys.argv[1], sys.argv[2], [a.split("=", 1) for a in sys.argv[3:]]
N = Image.open(neutral_path).convert("RGB"); n = np.asarray(N, float); H, W = n.shape[:2]
masks, frames = {}, {}
for label, path in pairs:
    path, _, own = path.partition("@")          # a frame can name the picture it was edited from (a different outfit)
    ref = np.asarray(Image.open(own).convert("RGB"), float) if own else n
    f = Image.open(path).convert("RGB")
    if f.size != N.size: sys.exit(f"{label}: size {f.size} differs from {N.size}")
    a = np.asarray(f, float); d = np.abs(a - ref).max(axis=2)
    away = (d > 18)
    if away.mean() > 0.25: print(f"WARNING {label}: {100*away.mean():.0f}% of the picture changed, more than just the face")
    m = Image.fromarray(away.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(9))
    masks[label], frames[label] = np.asarray(m), a
allm = np.maximum.reduce(list(masks.values())); ys, xs = np.nonzero(allm > 8)
pad = 12
x0, y0 = max(0, xs.min() - pad), max(0, ys.min() - pad); x1, y1 = min(W, xs.max() + pad), min(H, ys.max() + pad)
bw, bh = x1 - x0, y1 - y0
cols = max(1, int(np.ceil(np.sqrt(len(pairs) * bh / bw))))
cols = min(cols, len(pairs)); rows = int(np.ceil(len(pairs) / cols))
atlas = np.zeros((rows * bh, cols * bw, 4), np.uint8); cells = {}
for i, (label, _) in enumerate(pairs):
    c, r = i % cols, i // cols
    atlas[r*bh:(r+1)*bh, c*bw:(c+1)*bw, :3] = frames[label][y0:y1, x0:x1].clip(0, 255).astype(np.uint8)
    atlas[r*bh:(r+1)*bh, c*bw:(c+1)*bw, 3] = masks[label][y0:y1, x0:x1]
    cells[label] = [c, r]
os.makedirs(out_dir, exist_ok=True)
Image.fromarray(atlas, "RGBA").save(f"{out_dir}/atlas.png", optimize=True)
json.dump({"box": [int(x0), int(y0), int(bw), int(bh)], "grid": [cols, rows], "cells": cells}, open(f"{out_dir}/face.json", "w"), indent=1)
print(f"atlas {cols*bw}x{rows*bh} for {len(pairs)} frames, head box {bw}x{bh} at {x0},{y0}:", ", ".join(cells))
