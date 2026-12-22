# Lady Ruby — button access and back-panel repair R1

**22 December 2026. CAD checked; physical snap-fit and button access still require a test.**

This repair is for the Samsung Galaxy Tab A8 SM-X200 frame in this repository. It preserves the existing ornament mounts and the lower-carrier joining interface. It is not a replacement design for every cosmetic issue.

## Reprint only these three parts

| File | Use | Printer / material |
| --- | --- | --- |
| 03-Upper-Carrier-Button-Access.stl | Replaces upper structural carrier | P1S, 0.6 mm nozzle, gold PLA |
| 06-Upper-Back-Button-Access.stl | Replaces small upper back panel | K1C, 0.4 mm nozzle, plain or Hyper PLA |
| 07-Lower-Back-Button-Access.stl | Replaces large lower back panel | K1C, 0.4 mm nozzle, plain or Hyper PLA |

**Keep the lower gold carrier, all four decorative gold rails, and undamaged joining keys.** Remove loose/broken blue hook remnants from the gold slots with the tablet out before fitting new panels.

The blue panel in the photos appears to have missing hook tips. Do not rely on a panel with missing hooks to retain the tablet.

## Print the small snap test first

1. Print `00-Test-Socket.stl` using the carrier's nozzle/material/settings and `00-Test-Clip.stl` using the back-panel settings. Both are extracted from the actual mating geometry.
2. Let both cool. Turn the clip over so its hook points into the socket. Align the hook with the narrow socket opening and press straight in while supporting the flat base. Do not bend it sideways.
3. It must seat and retain without cracking or requiring hard force. If it does not, stop before the full backs and report whether it binds, cracks, or is loose. Do not glue a failed fit.

A successful coupon tests one hook/socket pair, not whole-panel flatness or tablet retention.

## Overnight print order and setup

After the coupon fits, run 03 on the P1S and the two backs separately on the K1C. Print the smaller 06 first so button access can be checked early. All STLs are already oriented on the bed: carrier front down, backs flat with hooks upward. Do not scale or auto-orient them.

Suggested starting settings (not a pre-sliced or timed job):

- Carrier: 0.24 mm layers, 0.20 mm first layer, 4 walls, 20% infill.
- Backs: 0.20 mm layers, 4 walls, 20% infill. Check the slicer preview shows solid hook stems.
- Use the correct printer, nozzle, plate and filament presets. Keep the filament's volumetric-flow limit; avoid speed-boost mode for these hooks.
- Use a 4 mm outer brim for the full parts and a clean build surface. The checked XY bounds allow this on the specified beds. Preview placement before sending.
- Geometry is intended to print without supports. Inspect the sliced hook ramps and first layer before starting; no slicer verification or time estimate is included here.

## What changed

- An 8 mm-wide rear access bay on the button side, from 30 to 105 mm below the top of the tablet, with corresponding notches in BOTH backs. This is a broad allowance based on the tape photographs, not an exact button measurement.
- Hook stems increased from 1.2 to 1.6 mm, extending inward while preserving their outer face and existing slot positions. Barbs reduced from 0.45 to 0.35 mm. Root flare reduced to fit existing sockets. These are fit/geometry changes, not proof of improved printed strength.
- Hooks overlapping the access bay are removed; the remaining hooks carry retention.
- The opening leaves at least 4.1 mm radially to the hanging-slot cavity and does not intersect ornament seats or the frame-half joint.

Buttons are reached from the REAR opening; this does not add buttons to the visible front. Take the frame off the wall to reach them. Before closing the backs, place the tablet in the carrier and confirm both controls can be pressed and released freely. If the real positions fall outside the bay, do not force the tablet or enlarge the part with the tablet installed.

## Assembly and checks

Dry-fit without the tablet first. Support each hook locally when seating its panel. Do not flex the whole panel to force several hooks at once. With the tablet installed, confirm no control is held down, the cable has clearance, and the screen is not under pressure. Test retention over a padded table before hanging.

The existing decorative rail seams are unchanged: the original nominal 0.26 mm seam gap remains. This pack does not correct mismatched decorative grooves. Do not expect the carrier replacement to hide those joints.

## Verification and editable source

`checks.json` records watertight, single-component meshes; bed bounds including a 4 mm brim; zero panel/carrier intersection in the seated position; and clearance from protected features. This does not validate real-world tolerances, layer bonding, insertion force, fatigue, or hanging strength.

`build.py` uses `frame/frame.py` from repository commit 62973fb4db2b99b05e9504555cc5fe36fbde7ccc. Install the repository's `frame/requirements.txt`, then run `python frame/repairs/button-access-r1/build.py` from the repository root. Source is additive; original production files remain available.
