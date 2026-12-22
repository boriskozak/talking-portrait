# Interactive assembly guide

Open `/assembly.html` on the running talking-portrait app. An owner-private hosted copy is at https://lady-ruby-assembly-boris.bkozak.chatgpt.site.

The buildless page uses locally vendored Three.js 0.180.0, actual CAD-derived display meshes and the existing Ruby portrait. No external scripts, analytics, camera access or application secrets. Checklists stay in localStorage on the current browser. Play/pause, step replay, scrub, speed, front/back views and joint close-ups are included.

## Rebuild display geometry

Install the requirements in `frame/requirements.txt`, plus `fast-simplification`, then run:

```sh
python tools/assembly/build_assets.py
```

This reads the production STLs in `frame/out` (including the zipped end rail) and writes `public/assembly/ruby-assembly.glb` and `mesh-provenance.json`. It never modifies printable geometry. Display-only ornament meshes are decimated for browser performance. Provenance records source SHA-256 hashes and mesh bounds.

Coordinates use millimetres: X across the portrait, Y up, Z toward the wall. Front trim is at negative Z; the tablet and backs sit behind it. Tablet and cable are reference shapes, not measured accessory CAD. Key placement follows the source socket positions. Animation illustrates insertion direction, not elastic deformation, collision testing or strength certification. Verify actual fit before hanging.

## Verification

- JavaScript syntax checked with `node --check public/assembly/guide.js`.
- Browser checked: actual geometry/portrait rendering, playback/pause, key close-up, final assembly, checklist persistence and reset.
- 26 GLB objects: eight large printed parts, 16 ornament keys, tablet and screen. The portrait, camera marker and schematic cable are added by the viewer.
- Print files remain unchanged.
