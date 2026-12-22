# Lady Ruby — gilded leaf frame

Current lightweight design for the **Samsung Galaxy Tab A8 10.5 (SM-X200)** in portrait orientation. Updated December 22, 2026 from the saved packages used during this build.

Four gold decorative rails, two lightweight carriers, two removable ribbed backs, and 16 solid press-fit ornament keys. Carriers join with dovetails and shallow catches; backs clip on. Frame assembly needs no screws or glue. Wall anchors are separate.

[Interactive 3D assembly guide](https://lady-ruby-assembly-boris.bkozak.chatgpt.site): rotate, zoom, replay individual steps and check off your progress. The hosted copy is owner-private; the source is in `public/assembly.html` and `public/assembly/`.

![Assembly steps](previews/Ruby-Assembly-Steps.jpg)

## Files and print order

| Part | Quantity | Files | Printer / nozzle |
| --- | --- | --- | --- |
| Leaf end rails | 2 | [end_leaf.stl.zip](out/end_leaf.stl.zip) | P1S / 0.2 mm |
| Side ornaments | 1 camera, 1 plain | [02 side ornaments](prints/p1s-0.2/02-Side-Ornaments-0.2.3mf) | P1S / 0.2 mm |
| Ornament keys | 16 + 4 spare | [05 keys](prints/p1s-0.2/05-Keys-0.2.3mf) | P1S / 0.2 mm |
| Upper carrier | 1 | [03 upper carrier](prints/p1s-0.6-silk/03-Light-Upper-Frame.3mf) | P1S / 0.6 mm |
| Lower carrier | 1 | [04 lower carrier](prints/p1s-0.6-silk/04-Light-Lower-Frame.3mf) | P1S / 0.6 mm |
| Back panels | 1 upper, 1 lower | [K1C STLs and instructions](prints/k1c-0.4/) | K1C / 0.4 mm |
| Backs, alternative printer | 1 upper, 1 lower | [plain/Hyper PLA projects](prints/p1s-0.6-plain-pla/) | P1S / 0.6 mm |

Finish gold ornaments and keys first, then swap the P1S once to 0.6 mm for carriers. The K1C can print backs independently: **lower (07), then upper (06)**. Existing completed end rails remain compatible.

The end-rail STL is compressed losslessly because it exceeds the GitHub connector’s upload-request limit. All other production STLs are directly accessible.

The recovered lightweight package omitted plate 01 because the end rails were already printing or complete. The unchanged STL is included in a ZIP for replacements (unzip before importing); the old configured plate-01 project is not included. Print it flat underside down, relief upward, using a suitable P1S 0.2 mm silk profile and inspect the slice.

Open Bambu 3MFs **as projects** to retain their settings. Select the actual printer, installed nozzle, plate and filament slot, then re-slice. These are editable projects, not ready-to-run G-code. K1C STLs are geometry only: apply the included settings in Creality Print's native K1C 0.4 mm profile. Never send P1S G-code to the K1C.

## Materials and settings

- Gold silk PLA for ornaments and carriers. The carrier side walls are visible from oblique angles.
- Plain or Hyper PLA for backs. Black is discreet; blue is acceptable because backs face the wall, although color may show through openings or from extreme angles. PETG is not required for this plan.
- Support each connection locally and press progressively. Silk is brittle: do not pull leaf tips or force a binding key or clip.

| Saved P1S project | Layer height | Notes |
| --- | --- | --- |
| Sides, 0.2 nozzle | 0.12 mm | Detail profile, 1.6 mm³/s flow cap |
| Keys, 0.2 nozzle | 0.10 mm | Solid; four identical spares |
| Gold carriers, 0.6 nozzle | 0.24 mm | 0.20 mm first layer; 220°C nozzle, 60°C textured PEI; 4 mm³/s cap |
| Plain/Hyper PLA backs, 0.6 nozzle | 0.28 mm | 0.20 mm first layer; 220°C nozzle, 60°C bed; 18 mm³/s cap, verify for actual filament |

Saved first-layer wall/infill speeds are 20/30 mm/s. Supports are off. These settings are starting points, not guarantees for every spool. Older silk-back projects remain under `prints/p1s-0.6-silk/` as alternatives; plain PLA or K1C supersedes them for this build.

Clean and dry the plate, avoid fingerprints, enable bed leveling and watch the first layer. Adhesion failures occurred during the build, including a lifted back-panel corner. Check cooled panels for flatness; do not force warped panels into the gold frame.

K1C back dimensions: **176.5 × 90.55 × 16 mm** upper; **176.5 × 170.55 × 16 mm** lower. Both fit a 220 mm bed with a 4 mm brim, one per plate. Suggested settings: 0.24 mm layers, 0.20 mm first layer, three walls, four top/bottom layers, 15% infill, supports off. Read [full K1C instructions](prints/k1c-0.4/PRINT-INSTRUCTIONS.txt).

Historical slice estimates are in [validation/historical](validation/historical/). They describe those saved slices, not remaining print time. Read the current estimate after slicing. K1C toolpaths have not been validated here.

## Assembly and tablet insertion

1. Remove brim remnants from mating surfaces. Join carriers with their dovetails and shallow catches; the seam is 20 mm below center. The mating motion is perpendicular to the portrait plane, not a long slide along the rail.
2. Insert each ornament key's short end about **2.35 mm** into the ornament, leaving about **4 mm** for the carrier. Use six keys per end rail and two per side. Support around each socket. Side ornaments cover the carrier seam.
3. Place the frame face down on a soft surface without loading leaf tips. Insert the tablet from the rear, screen toward the gold face, **camera on the right viewed from the front**, USB-C at the bottom. Pads must support the bezel while the lit screen stays clear of the frame.
4. Fit the right-angle USB-C plug and route the cable through the bottom groove. Check camera, speakers, microphones and buttons against the actual tablet.
5. Install **lower back first, then upper**, hooks and pressure springs toward the tablet. Press near each hook. Confirm tablet capture while supporting the assembly before hanging.
6. Wall keyhole centers are 196.3 mm apart; 8.5 mm entry and 4.2 mm throat. After a 10 mm downward seating movement, screw shanks sit 62.2 mm below the top. Choose fixings for the wall and loaded weight.

For service, remove the frame from the wall, then release back hooks progressively using the pry slots. Leave trim attached for routine tablet access. To split carriers, remove the tablet, carefully release side ornaments, then release the catches.

![Exploded assembly](previews/Ruby-Assembly-Exploded.jpg)

Illustration colors identify parts; the actual carriers are gold and backs may be plain colored PLA.

## Antique finish

The current finish uses **NicPro N-014 Burnt Umber acrylic**. Test a failed print first. Brush a small amount of lightly thinned paint into deep leaf grooves and around bead bases, then immediately wipe raised surfaces with a barely damp cloth. Lift pooling with a clean damp brush. Keep leaf ridges and broad flat surfaces predominantly gold: soft shadows, not opaque brown stripes. Keep paint out of joints, tablet supports and optical openings. Dry before assembly.

## Unmeasured fit and validation limits

Tablet: **246.8 × 161.9 × 6.9 mm**, assumed 10.2 mm bezel, 0.6 mm pocket clearance per side. Source retains 1 mm screen standoff and 1 mm window overlap.

Camera offset/inset, button span, USB position/plug pocket, sound galleries and lens clearance remain named parameters in [frame.py](frame.py). The camera is visually confirmed at the right-side midpoint; exact inset and optical clearance need checking. Button positions remain assumptions. The purchased plug's full envelope has not been verified.

**The Ailun clip-on wide-angle lens is not accommodated or fit-verified.** `USE_LENS_CLEARANCE=False` remains the default. Enabling it alone does not validate the actual lens clip.

User photos show printed ornaments and structural printing progress. Complete tablet fit, snap-cycle durability and loaded wall retention have not been established. Geometry and slicer checks are not physical strength certification.

## Source and checks

CAD and ornament source are preserved from `Ruby-Lightweight-One-Swap.zip`; this repository update does not redesign mating geometry. `LIGHTWEIGHT=True` selects lightweight carriers/ribbed backs; `False` restores the preceding solid structure. Ornament parameters are at the top of [ornament.py](ornament.py).

```bash
cd frame
python -m pip install -r requirements.txt
python check.py             # eight shipped meshes and K1C copies
python frame.py             # regenerate parts and coupons
python check_generated.py   # full 18-mesh check, after regeneration
python prepare_plates.py    # optional geometry-only layouts, not configured profiles
```

Source also generates snap coupons, camera/key seats and an optional kickstand. They are not shipped as validated current production STLs in this snapshot. Old-design test/leg STLs and outdated previews were removed to avoid mixing revisions; Git history preserves them.

`validation/historical/` preserves earlier reports and audit scripts. Those scripts require their original baseline and G-code working directories; they are not standalone current-repo tests. `check.py` checks the shipped meshes for watertight positive volume, connected components, bed fit and Z placement. It does not prove support-free printing, fit or strength. Short bridges remain in sockets/openings.
