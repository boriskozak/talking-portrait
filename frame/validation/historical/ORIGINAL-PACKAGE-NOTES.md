# Ruby lightweight frame — final remaining-print package

**Keep both end rails. Let the partner currently printing finish. Neither needs reprinting.** The ornaments, sockets, tablet pocket, external dimensions and snap mating geometry retain the previous all-silk design. Only hidden carriers and back panels have been lightened. This package intentionally has no plate 01.

## Print sequence: one nozzle swap

Finish **02 then 05 on your installed 0.2 mm nozzle**. After those and the current rail are finished, swap once to **0.6 mm**, update the printer nozzle setting, and print **03, 04, 06, 07** from this package.

| Plate | Parts | Nozzle | Layers | Sliced time | Material |
|---|---|---|---|---|---|
| 02 | Both side ornaments | 0.2 mm | 0.12 mm | 6h 24m | 34.2 g |
| 05 | Joining keys: 16 + 4 spare | 0.2 mm | 0.10 mm | 0h 48m | 2.9 g |
| 03 | Light upper carrier | 0.6 mm | 0.24 mm | 6h 16m | 98.7 g |
| 04 | Light lower carrier | 0.6 mm | 0.24 mm | 5h 13m | 82.3 g |
| 06 | Ribbed upper back | 0.6 mm | 0.18 mm | 1h 44m | 25.0 g |
| 07 | Ribbed lower back | 0.6 mm | 0.18 mm | 2h 35m | 38.9 g |

**Remaining after the currently running rail: 23h 01m, approximately 282 g.** The 0.6 mm hidden structure accounts for 15h 49m of that. These six projects were fully sliced in Bambu Studio 2.9.2.65. Add changeovers, cleaning, nozzle replacement and possible retries. Subtract any sides or keys you have already finished. This is slightly above the earlier 18–22-hour target; use these measured slicer estimates instead.

The previous structural slice totaled about 24h 45m and 401 g. The new structure saves approximately 9 hours and 156 g. No increase in the 0.6 mm flow limit was used to obtain that saving.

## What changed

The carriers use large openings hidden by the gold ornament, continuous inner/outer walls, transverse ribs, and retained blocks around the wall anchors and seam. Bezel contact pads retain full-height bases. Ornament mounting sockets retain their original depth and surrounding material. The outside silhouette and the visible ornament remain unchanged.

Back panels use a perimeter and cross-ribs with longitudinal spines supporting the original tablet-pressure springs. Larger openings replace the small vent pattern. Their 13 hooks and the two carrier latches retain the prior geometry. Removing material makes the backing more flexible than the previous version; this is a lighter engineering prototype, not a physically load-tested production frame.

## Saved print settings

All projects: **220 C nozzle, 60 C textured PEI bed, first layer 20 mm/s, first-layer infill 30 mm/s; supports off.** 220 C is within the photographed spool label's 195–225 C range. Select your actual plate if it is not textured PEI. Wash and dry the plate after the earlier adhesion failure; avoid touching the printing surface. Enable bed leveling and watch the first layer.

0.2 mm sides and keys: unchanged detail settings from the corrected package; 1.6 mm3/s flow cap, 0.12 mm side layers, 0.10 mm solid keys. Four key spares are identical, not alternate fits.

0.6 mm carriers: **0.24 mm layers**. Back panels: **0.18 mm layers**. Both: 0.20 mm initial layer, nominal 0.62 mm lines, Arachne variable-width walls, two requested walls, 12% gyroid in wider regions, 0.72 mm top/bottom skins, 4 mm outside brim with 0.15 mm separation. Thin structural ribs print largely or entirely as walls. Outer and top speeds 40 mm/s; internal speeds 70 mm/s subject to a **4 mm3/s flow cap**. Auxiliary side fan off; part cooling enabled. The flow cap is a conservative starting choice, not measured filament capacity. Do not transfer it to the 0.2 mm nozzle.

Open each 3MF **as a project** and retain its settings. Match the physical nozzle to the project, select your gold AMS slot, slice, then send the job. Files are editable native projects, not presliced printer commands. Do not auto-orient or rescale the parts.

## Assembly

1. Remove brim remnants from fits. Join the two carriers using the dovetails and shallow clicking catches. The seam is 20 mm below center.
2. Insert each ornament key's shorter end approximately 2.35 mm into its socket, leaving about 4 mm to enter the carrier. Six keys per end rail and two per side rail. Support immediately around each socket and press progressively; do not force a stuck key or pull on the leaves. Use both completed end rails. The side ornaments span the carrier seam.
3. Support the frame on a soft surface and insert the tablet screen down, camera right and USB at the bottom. Verify the glass stays clear of the lip and the pads touch the bezel. Fit the right-angle cable and route it down the bottom groove. Check camera, speakers, microphones and button access against the actual tablet.
4. Fit the lower ribbed back, then the upper. Engage hooks one at a time near their roots. Confirm all catches engage and the tablet stays securely captured before hanging. The lower back spans the carrier seam.
5. Wall-keyhole centers remain 196.3 mm apart; 8.5 mm entry, 4.2 mm throat. The screw shank seats 62.2 mm below the top after a 10 mm downward slide. Wall hardware must suit the substrate and loaded weight. Wall mounting is separate from the screw-free frame assembly.
6. Take the frame off the wall before service. Use the rear pry slots to release panel hooks progressively. Leave ornaments installed for ordinary tablet access. To split the carrier, remove the tablet and carefully release the side ornaments before separating the ramped catches. Stop if a fit binds.

Keep the assembly supported while checking retention; inspect the silk parts for cracks or weak layers. The CAD retains the fit features, but physical snap retention and wall-load performance remain untested.

## Lens option and unmeasured positions

The Ailun clip-on lens is **not accommodated yet**. Standard camera mode remains selected. Camera, button, USB, microphone, speaker and lens-clip dimensions remain named parameters, with their previous assumptions. If using the lens, settle the camera-side ornament before swapping away from 0.2 mm. The already printed end rails remain compatible.

## Verification and source

All four new STLs passed watertight, volume, one-solid and 256 mm bed-fit checks. CadQuery difference checks confirmed retained geometry around the 16 ornament sockets, wall anchors, seam and hook seats. The original hooks and spring regions were compared with the new panels, and panel/carrier intersection checks passed. Final G-code samples confirmed two extrusion paths across the 1.2 mm shafts of all 13 hooks and two latches, with added width retained at their barbs.

These are geometry and slicing checks, not a physical strength certification. Short bridges remain in the original sockets and openings; no generated supports are required by the supplied profiles. The screen-gap and real-device port alignment still require checking during assembly.

Source/frame.py contains named lightweight parameters at the top; setting LIGHTWEIGHT=False restores the previous solid carrier and vented-panel CAD. Install Source/requirements.txt, then run Source/frame.py to regenerate the complete design. STLs in STL/ include the four changed structural parts and the unchanged ornaments/keys for reference. Print the numbered native projects for the prepared settings. The JPG preview shows actual hidden geometry; it is not a simulated strength result.
