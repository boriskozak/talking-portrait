import trimesh as tm, numpy as np
from pathlib import Path
rows=[]
for p in sorted(Path('out').glob('*.stl')):
 m=tm.load(p)
 parts=m.split(only_watertight=False)
 ok=m.is_volume and m.is_watertight and all(a.is_volume and abs(a.bounds[0,2])<.001 for a in parts) and max(m.extents)<256 and len(parts)==(3 if p.stem=='snap_test' else 1)
 print(p.stem, m.extents.round(2),len(parts),ok,flush=True)
 rows.append(ok)
assert len(rows)==18 and all(rows)
