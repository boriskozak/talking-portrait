# Build blink and talking frames for a new outfit by lifting the eyes and mouth from the original frames.
# Works when the new outfit image keeps the head exactly where it was (Astra did, to the pixel).
import sys, os, numpy as np
from PIL import Image, ImageFilter
base_dir, outfit_img, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
L = lambda p: Image.open(p).convert("RGB")
neutral, blink, speak = L(f"{base_dir}/Ruby-neutral.png"), L(f"{base_dir}/Ruby-blink.png"), L(f"{base_dir}/Ruby-speaking.png")
outfit = L(outfit_img)
assert outfit.size == neutral.size, f"outfit is {outfit.size}, expected {neutral.size}"
n = np.asarray(neutral, float); o = np.asarray(outfit, float)
head_shift = np.abs(n[500:1050, 350:880] - o[500:1050, 350:880]).mean()
if head_shift > 6: print(f"WARNING: the head moved or changed (mean difference {head_shift:.1f}). The blinks may not line up.")
def lift(frame):
    f = np.asarray(frame, float)
    m = (np.abs(f - n).max(axis=2) > 18).astype(np.uint8) * 255
    mask = Image.fromarray(m).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(9))
    mk = np.asarray(mask, float)[..., None] / 255
    return Image.fromarray((o * (1 - mk) + f * mk).clip(0, 255).astype(np.uint8))
os.makedirs(out_dir, exist_ok=True)
outfit.save(f"{out_dir}/portrait.jpg", quality=93)
lift(blink).save(f"{out_dir}/eyes-closed.jpg", quality=93)
lift(speak).save(f"{out_dir}/mouth-open.jpg", quality=93)
print("made", out_dir, f"(head difference {head_shift:.1f})")
