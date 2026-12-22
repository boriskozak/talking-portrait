"""Validate shipped production meshes and K1C back-panel copies."""
from pathlib import Path
import trimesh
import numpy as np
from zipfile import ZipFile
from io import BytesIO

ROOT = Path(__file__).resolve().parent
EXPECTED = {'frame_top', 'frame_bottom', 'back_panel_upper', 'back_panel_lower',
            'end_leaf', 'side_camera', 'side_plain', 'key'}

def check(path, bed, brim=0):
    if path.suffix == '.zip':
        with ZipFile(path) as archive:
            mesh = trimesh.load_mesh(BytesIO(archive.read('end_leaf.stl')), file_type='stl')
    else:
        mesh = trimesh.load_mesh(path)
    assert mesh.is_watertight and mesh.is_volume, f'Not a closed positive volume: {path}'
    assert len(mesh.split(only_watertight=False)) == 1, f'Disconnected mesh: {path}'
    assert abs(mesh.bounds[0, 2]) < 0.001, f'Not on bed: {path}'
    assert np.all(mesh.extents[:2] + 2 * brim <= bed), f'Exceeds bed: {path}'
    print(f'{path.name}: OK; {mesh.extents.round(2)} mm')
    return mesh

if __name__ == '__main__':
    for name in sorted(EXPECTED):
        path = ROOT / 'out' / f'{name}.stl'
        if name == 'end_leaf' and not path.exists():
            path = path.with_suffix('.stl.zip')
        check(path, 256)
    for number, label, stem in [('06', 'Upper', 'upper'), ('07', 'Lower', 'lower')]:
        mesh = check(ROOT / 'prints/k1c-0.4' / f'{number}-K1C-{label}-Back.stl', 220, 4)
        original = trimesh.load_mesh(ROOT / 'out' / f'back_panel_{stem}.stl')
        assert np.allclose(mesh.extents, original.extents, atol=0.001)
        assert np.isclose(mesh.volume, original.volume, rtol=1e-6)
    print('All shipped meshes passed. Physical fit and strength require separate checks.')
