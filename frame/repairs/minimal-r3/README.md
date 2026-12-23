# Lady Ruby — keep-the-finished-frame repair R3

**Use this pack instead of the eight-piece R2 pack.** Keep all four painted gold rails, the existing lower carrier and your existing gold keys.

## Print only these replacements

| Part | Printer / material | Purpose |
| --- | --- | --- |
| 03 Upper carrier | P1S, 0.6 mm, gold PLA | Tighter sliding-joint socket and latch recesses, rear button opening, easier key sockets |
| 06 Upper back | K1C, 0.4 mm, plain/Hyper PLA | Revised hook stems and button clearance |
| 07 Lower back | K1C, 0.4 mm, plain/Hyper PLA | Revised hook stems and button clearance |

For the visible gap, also print **one small 08 gold seam band** per seam you want covered. A four-band plate is provided if you want the same detail at all four joins. These are small collars, not new decorative rails. Each is 38 mm across the rail and 6 mm along it, with a nominal 0.9 mm wall. A band covers the seam; it does not correct mismatched moulding geometry underneath.

## First: the small fit checks

Print the `00-Gold-Fit-Tests` plate with your gold-carrier settings, and `00-PLA-Snap-Test-K1C` with your back-panel settings. They contain samples cut from the actual mating geometry.

- **Joint:** the upper sample has the revised female socket; the lower sample reproduces the original male dovetail. Align the seam faces and slide the male into the socket from the open rear along the thickness direction. Seat the front stop and check the latch. Stop if it binds or still wobbles; report the fit before printing the full upper carrier. The upper sample can also be checked against the matching joint on your existing lower carrier.
- **Back snap:** turn the blue/PLA test clip over, put its hook into the gold test socket and press straight in while supporting the base. It must retain without cracking or hard force.
- **New upper's key slots:** use the TWO-dot slot underneath the small strip. It is 6.5 x 3.4 mm, matching the new upper only. Test several of your existing keys edge-on. One-dot and three-dot slots are diagnostic alternatives, not sizes used in the full upper.
- **Seam band:** print one and try it over a gold seam before printing the optional four-band plate. It is based on the nominal CAD profile, not a scan of the painted prints.

## Fit your existing keys to the pieces you are keeping

No new keys are needed. Work on the hidden slots only, with the tablet removed.

1. Protect the painted face on a soft cloth. Identify which key goes in each pair of slots so you can keep its fit consistent.
2. Insert the key **edge-on**: the thin roughly 2.9 mm dimension enters the narrow side of the slot. Do not try to insert its broad square face. Try both edge-on orientations before removing material; use the one that starts most easily.
3. Use a fine flat needle file, or a narrow strip of fine sandpaper over a thin flat shim. First remove any raised lip at the slot entrance.
4. If it still binds across its width, take a few light strokes from the **short end walls** of the slot to lengthen the opening. Test repeatedly. Only ease the long walls if the key's thickness is actually binding. Stop as soon as it slides with light finger pressure.
5. Do not deepen the blind slot, break through its roof, or alter the front decoration. Do not file the keys. This is local hand-fitting, not an instruction to enlarge every slot to a fixed dimension.
6. Mark about 2.2 mm from the entering edge of the key and insert that much into the decorative rail. Leave the remainder exposed for the carrier pocket. This avoids having to distinguish the original key's almost invisible short taper.

The original key is 6.35 x 6.04 x 2.86 mm in CAD; original slots are 6 x 3 mm. This is why the face looks square and why forcing it was inappropriate. Actual printed sizes vary.

## Align, glue and cover the gap

Dry-fit the frame and all rails first. Support the finished front on a clean soft surface. Seat the carrier joint fully, align the visible inner edges and bead rows as well as the existing pieces permit, and keep the whole assembly flat. Do not force warped rails flat by loading the tablet.

With the tablet still removed, apply tiny dabs of superglue at the already-fitted trim keys/hidden mating surfaces. Keep glue away from the camera opening, button bay, sliding joint and back-panel sockets. Check alignment before the adhesive sets. Follow the glue's cure instructions and let fumes dissipate before reinstalling the tablet. If bonding over paint is weak, clean only the small hidden contact spots, not the visible finish.

**The seam band is a cover, not a structural joint.** Its underside follows the moulding's nominal relief envelope with 0.15 mm clearance. Place it across the join, centred on the gap, with the curved underside following the existing ridges. Turn it end-for-end across the rail if the ridge profiles do not match. Never force it onto the wrong orientation.

Use it only where it can sit on both sides of the seam; allow roughly 2 mm of overlap on each side (so the remaining gap should be about 2 mm or less). If there is a large height step or it rocks badly, do not fill a large void with superglue. Send a close-up of that dry fit instead.

Glue the band to both rails with tiny dabs at its hidden contact areas. Gel superglue is easier to control than thin liquid for this. Touch up with your metallic gold acrylic if desired, then add a little of the same brown antiquing around the band's edges. Four matching bands make the joins a repeated decorative detail. This covers the black gap without reprinting or sanding away your finished ornaments.

## Printing and plate files

The 3MF files are **geometry-only layouts**, not sliced jobs or configured printer profiles. Import as geometry, choose your actual machine/nozzle/filament and slice. Individual STLs are also included. Do not scale or auto-orient them.

- 03: P1S 0.6 mm, 0.24 mm layers / 0.20 mm first layer, 4 walls, 20% infill as a starting point.
- 06 and 07: K1C 0.4 mm, plain or Hyper PLA, 0.20 mm layers, 4 walls, 20% infill. Check that hook stems are solid in preview.
- 08 band: gold, supplied on its narrow edge, 0.16–0.20 mm layers, 3 mm brim, no supports intended. Use variable line width/Arachne if your slicer offers it; check the curved wall is continuous. The 0.4 mm nozzle resolves the thin profile more easily, but check your 0.6 mm preview before changing hardware.
- Full-size parts: clean plate, 4 mm outer brim, normal filament flow limits. Avoid speed-boost mode for the fit parts. No print times have been measured; use the slicer estimates.

After fit tests pass, print 03 on the P1S while the K1C runs 06, then 07. Hand-fit the retained trim slots while the machines run. Try one seam band before the optional four-band plate.

## What was checked, and what is still untested

The new upper and both backs were checked against the **original, unmodified lower carrier**, not the enlarged-slot lower from R2. Meshes are watertight single solids, fit the indicated beds with brim allowance, and have zero seated panel/carrier solid intersection in CAD. The new dovetail socket allowance is 0.10 mm instead of 0.22; the latch recess allowance is 0.08 instead of 0.18. The original male joint is unchanged.

The button bay is 8 mm wide and spans 30–105 mm below the top of the tablet on the button side, based on the photographs. Confirm both controls release freely during dry-fit. The bay is accessed from the rear; take the frame off the wall to use it. The cut avoids the hanging cavities and ornament sockets. Revised back stems are 1.6 mm thick with 0.35 mm barbs.

The seam-band cross-section is derived from the original relief and checked clear of its sampled envelope; it is not physically fit-tested on your painted rails. Geometry checks do not prove real-world insertion force, layer strength, physical button clearance, or retention. Remove broken old blue hook fragments and check final tablet retention over a padded table before hanging.

Source generators and validation reports are included. The source folder follows the repository layout. Install `frame/requirements.txt` plus `shapely`; run build.py, seam_bands.py, then plates.py in `frame/repairs/minimal-r3`. Original artwork source is included for the band's relief profile.
