# Talking portrait frame (Galaxy Tab A8 10.5, portrait), snap-together version

A classic moulded picture frame for a Samsung Galaxy Tab A8 10.5 (SM-X200) hung tall on the wall. From the front you see a gilded style moulding (rounded outer edge, a deep half-round groove, a thin reed, and a 45 degree slope with a small bead running down to the picture). The window shows only the lit part of the screen and hides the black bezel.

<p align="center"><img src="previews/front_assembled.jpg" width="300" alt="Front"> <img src="previews/exploded.jpg" width="440" alt="Exploded"></p>

It is 4 printed pieces that snap together. No screws, no glue, no loose pins or keys:

- The two frame halves slide together on built-in dovetails and click shut with a small latch on each side.
- Two vented back panels clip into the frame with snap hooks and hold the tablet in place.

Finished size: 207.5 mm wide, 292.4 mm tall, 24.2 mm deep. The window is 139.5 x 224.4 mm, so it covers 1 mm of the picture on every side. The seam between the halves is 20 mm below the middle, away from the camera. The panels split 40 mm above the middle, so the lower panel spans the seam and locks it.

Files:

- `frame.py` is the parametric source (CadQuery). All key sizes are named variables at the top. Run `python3 frame.py` to rebuild every STL. It also prints the bending strain of the latches and hooks.
- `check.py` checks every STL is watertight and fits a 256 x 256 mm bed.
- `render.py` makes the PNG previews in `previews/` (it uses the meshes in `previews/_asm/`).

## Print the test piece first

`out/snap_test.stl` is three small coupons cut straight from the real parts:

1. a piece of the bottom half with the dovetail tenon, a latch, one hook slot and one leg socket;
2. a piece of the top half with the matching dovetail socket and latch recess;
3. a strip of the lower back panel with one snap hook.

Print it in the same filaments you will use for the real parts, then check:

- The dovetail slides together by hand and the latch clicks when the front faces are flush.
- The hook snaps into its slot with a firm push, and comes back out when you lever the strip up.

If the dovetail is too tight, raise `DT_CLR` by 0.05 mm. If it rattles, lower it. If the latch will not click, raise `LATCH_CLR`. For the hook: too hard to push in, lower `HOOK_BARB` or raise `HOOK_CLR`; falls out, raise `HOOK_BARB`. Rebuild and reprint the test until it feels right.

## What to print

| File | Size in mm (X x Y x Z) | Qty | Orientation on the bed | Material |
|---|---|---|---|---|
| `out/snap_test.stl` | 74.1 x 39.0 x 24.2 | 1 (first) | As exported (3 pieces) | Same as the real parts |
| `out/frame_top.stl` | 207.5 x 166.2 x 24.2 | 1 | Front face down (as exported) | Silk gold PLA |
| `out/frame_bottom.stl` | 207.5 x 133.2 x 24.2 | 1 | Front face down (as exported) | Silk gold PLA |
| `out/back_panel_lower.stl` | 176.5 x 170.6 x 15.0 | 1 | Outside face down, hooks up (as exported) | Plain PLA or PETG |
| `out/back_panel_upper.stl` | 176.5 x 90.6 x 15.0 | 1 | Outside face down, hooks up (as exported) | Plain PLA or PETG |
| `out/kickstand_leg.stl` | 101.0 x 100.7 x 8.0 | 2 (optional) | Lying flat (as exported) | Any PLA |

Every part fits the Bambu Lab P1 series 256 x 256 mm plate and prints without supports.

Which parts bend:

- The back panels carry the flexing snap hooks, so print them in plain PLA or PETG, not silk PLA. Silk PLA has weak layer bonding and the hook arms bend across the layers.
- The frame halves carry the two seam latches, and those are part of the silk gold frame. They are deliberately soft, at about 1 percent strain when they flex, so silk PLA is fine for them. If one ever cracks, the back panels still hold the halves together.
- The panel hooks flex to about 1.2 percent.

## Print settings

- Layer height 0.2 mm (0.16 mm gives a smoother moulding on the frame halves).
- 3 walls, 4 top and bottom layers, 15% gyroid infill. Use 4 walls on the back panels so the hook arms are solid.
- Supports off. The front face only uses flat strips that sit on the plate, 45 degree slopes, and grooves narrow enough to bridge. The dovetail runs straight up, with a 45 degree front end, and the hook barbs and undercuts are under 1 mm.
- Use a smooth PEI or cool plate for the frame halves. The flat strips on the front are the bed side, so a smooth plate gives them a glossy gold finish.
- Put the seam position on "Back" or "Aligned".
- Keep elephant foot compensation on (about 0.1 to 0.15 mm) so the dovetail and latch keep their clearances near the plate.

## Hardware

- 2 wall screws with anchors: head 6.5 to 8 mm across, shank 4 mm or less.
- A right angle (90 degree) USB-C cable whose plug turns toward the back of the tablet. The plug head must fit in a 34 mm wide x 15 mm deep pocket.

## Assembly

1. **Join the halves.** Lay the top half face down on a flat table. Hold the bottom half face down above it, with its two dovetail tenons over the two open sockets in the back of the top half. Push the bottom half straight down. It slides in from behind until both front faces sit flat on the table, and the two latches click. On the wall this means the bottom half slides in from behind and stops flush.
2. **Fit the tablet.** Drop the tablet in screen down, USB-C port at the bottom. The front camera must line up with the round hole beside the window. Looking at the back, that is the left side bar.
3. **Cable.** Plug in the right angle USB-C cable. The plug sits in the pocket below the tablet. Lay the cable in the groove that runs down to the bottom edge.
4. **Clip the panels.** Put the lower back panel in its recess, hooks down, lined up with the slots in the ledge, and press around its edges until every hook clicks. Then do the upper panel. The bumps on the flexible tongues press the tablet gently forward.
5. **Hang it.** Put two screws in the wall 192.3 mm apart, level, with the heads standing 4 to 5 mm off the wall. Put the heads into the round holes of the two keyholes and let the frame slide down 10 mm. When hung, the screws sit 111.2 mm below the top edge of the frame.
6. **Shelf (optional).** Push the two legs into the angled sockets on the back of the lower half. The frame then leans back about 12 degrees.

## Taking it apart

- **To get the tablet out,** take the frame off the wall and lay it face down. Each panel has a pry slot in the frame next to its edge, on the side away from the buttons. Put a flat screwdriver or a coin in the slot, slide the tip under the panel edge and lever up. The hooks have sloped catches, so they let go without breaking. Lift the panel out, then the tablet.
- **To separate the halves** (rarely needed), remove both panels and the tablet first. With a small flat screwdriver, push each latch plate away from the seam through its slot at the back. Then pull the bottom half straight back off the dovetails.

## What is built in

- Small pads on the back of the lip touch only the black bezel glass, so the screen sits 1 mm off the frame.
- Flexible tongues with a bump in each back panel press the tablet forward by 0.5 mm, so it does not rattle.
- Vent slots in both back panels, over the tablet only.
- Sound channels along the top and bottom of the tablet pocket with slots out through the top and bottom edges of the frame, so the four speakers and the top microphone are not blocked.
- A notch in the side bar gives access to the power and volume keys from the side.
- A flared hole in front of the camera so its view is not cut off (60 degree clear cone by default).
- Optional clearance for a clip-on wide angle phone lens: set `USE_LENS_CLEARANCE = True`.
- 13 snap hooks in total: 6 on the upper panel, 7 on the lower panel (2 of them in the top half, which is what locks the seam).

## Measure before printing

Measure your own tablet with calipers and update these variables at the top of `frame.py` before you print. Then run `python3 frame.py` and `python3 check.py`.

| What | Variable | Default | How to measure |
|---|---|---|---|
| Which side the camera is on (screen facing you, USB-C at the bottom) | `CAM_SIDE` | +1 (your right) | Look at it. Use -1 if the camera is on your left. |
| Camera distance from the tablet edge to the lens centre | `CAM_INSET` | 5.1 mm (middle of the bezel) | Calipers from the outer edge of the body to the centre of the lens. |
| Camera position along the long edge | `CAM_Y` | 0 (centred) | Distance from the middle of the long edge, + toward the top. |
| Where the power and volume keys are along that edge | `BTN_Y0`, `BTN_Y1` | -118 to -55 mm (lower part of the camera side) | Measure from the middle of the long edge to each end of the key group, + toward the top. Add 5 mm each end. Not verified: the keys could be near the top instead. |
| USB-C port offset from the centre of the bottom edge | `USB_X` | 0 | Calipers from the middle of the bottom edge. |
| Your USB-C plug head | `USB_POCKET_W`, `USB_POCKET_DEPTH` | 34 x 15 mm | Measure the plug body with the cable bend. |
| Speaker grille positions on the top and bottom edges | `GALLERY_HALF` | sound channel runs 68 mm each side of centre | Check all four grilles sit inside that span. |
| Body corner radius | `TAB_CORNER_R` | 8 mm | Only affects the preview. The pocket has square corners, so any radius fits. |
| Bezel width and screen size | `TAB_BEZEL` | 10.2 mm | Check the lit area is 141.5 x 226.4 mm and centred. |
| Tablet thickness (no case or skin) | `TAB_T` | 6.9 mm | Calipers. Add the skin thickness if you keep one on. |
| Clip-on lens size, if used | `LENS_D`, `LENS_CLIP_W` | 19 mm, 24 mm | Lens barrel diameter and clip width. |
| Dovetail fit | `DT_CLR` | 0.15 mm per side | Tune with the test piece. |
| Seam latch fit | `LATCH_CLR`, `LATCH_BUMP` | 0.15 mm, 0.7 mm | Tune with the test piece. |
| Panel hook fit | `HOOK_BARB`, `HOOK_CLR`, `HOOK_RETAIN_DEG` | 0.7 mm, 0.15 mm, 35 degrees | Tune with the test piece. A larger angle holds harder and is harder to pry off. |
| Leg fit | `LEG_SOCKET_CLR` | 0.2 mm | The test piece has one leg socket; try the leg's tongue in it. |

Two more things to know: the light sensor sits somewhere in the bezel near the camera and may be covered, so turn off adaptive brightness and set brightness by hand. The microSD and SIM tray on the other long edge is covered by the frame; set it up before you mount the tablet.
