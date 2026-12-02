# Talking portrait frame (Galaxy Tab A8 10.5, portrait)

A classic moulded picture frame for a Samsung Galaxy Tab A8 10.5 (SM-X200) hung tall on the wall. From the front you see a gilded style moulding (rounded outer edge, a deep half-round groove, a thin reed, and a 45 degree slope with a small bead running down to the picture). The window shows only the lit part of the screen and hides the black bezel. The tablet drops in from the back and two vented back panels hold it in place.

<p align="center"><img src="previews/front_assembled.jpg" width="320" alt="Front"> <img src="previews/back_view.jpg" width="480" alt="Back"></p>

Finished size: 207.5 mm wide, 292.4 mm tall, 24.2 mm deep. The window is 139.5 x 224.4 mm, so it covers 1 mm of the picture on every side.

Files:

- `frame.py` is the parametric source (CadQuery). All key sizes are named variables at the top. Run `python3 frame.py` to rebuild every STL.
- `check.py` checks every STL is watertight and fits a 256 x 256 mm bed.
- `render.py` makes the PNG previews in `previews/` (run `frame.py` first; it writes the assembled meshes to `previews/_asm/`).

## What to print

| File | Size in mm (X x Y x Z) | Qty | Orientation on the bed | Material |
|---|---|---|---|---|
| `out/frame_top.stl` | 207.5 x 146.2 x 24.2 | 1 | Front face down (as exported) | Silk gold PLA |
| `out/frame_bottom.stl` | 207.5 x 146.2 x 24.2 | 1 | Front face down (as exported) | Silk gold PLA |
| `out/back_panel_lower.stl` | 176.5 x 170.6 x 4.3 | 1 | Outside face down, bumps up (as exported) | Any PLA or PETG |
| `out/back_panel_upper.stl` | 176.5 x 90.6 x 4.3 | 1 | Outside face down, bumps up (as exported) | Any PLA or PETG |
| `out/bowtie_key.stl` | 8.8 x 23.8 x 7.8 | 2 | Flat (as exported) | Plain PLA or PETG |
| `out/pin.stl` | 3.9 x 3.9 x 16.0 | 4 | Standing up (as exported) | Plain PLA or PETG |
| `out/kickstand_leg.stl` | 101.0 x 100.7 x 8.0 | 2 (optional) | Lying flat (as exported) | Any PLA |

Every part fits the Bambu Lab P1 series 256 x 256 mm plate and prints without supports. The two frame halves fit on one plate each.

Silk PLA has weak layer bonding, so print the pins, keys and legs in plain PLA or PETG. You can swap the printed pins for 4 mm x 16 mm steel dowel pins if you have them.

## Print settings

- Layer height 0.2 mm (0.16 mm gives a smoother moulding on the frame halves).
- 3 walls, 4 top and bottom layers, 15% gyroid infill.
- Supports off. The front face only uses flat strips that sit on the plate, 45 degree slopes, and grooves narrow enough to bridge.
- Use a smooth PEI or cool plate for the frame halves. The flat strips on the front are the bed side, so a smooth plate gives them a glossy gold finish. A textured plate will show its texture on the front.
- Put the seam position on "Back" or "Aligned" so seams land on the hidden edges.
- Brim is not needed. Add a 3 mm brim on the frame halves only if the corners lift.

## Hardware

- 13 x M3 x 10 mm countersunk (flat head) self tapping screws for the back panels.
- 2 wall screws with anchors: head 6.5 to 8 mm across, shank 4 mm or less.
- A right angle (90 degree) USB-C cable whose plug turns toward the back of the tablet. The plug head must fit in a 34 mm wide x 15 mm deep pocket.

## Assembly

1. Test fit first. A pin should push into its hole by hand and a bow-tie key should tap into its pocket with light force. If anything is tight, sand the key or pin, not the frame.
2. Push the 4 pins into the holes on the seam face of one frame half (2 per side). Press the other half on so the seam closes.
3. Lay the joined frame face down on a towel. Tap one bow-tie key into each pocket that straddles the seam on the back of the side bars. No glue is needed.
4. Drop the tablet in screen down, USB-C port at the bottom. The front camera must line up with the round hole beside the window. Looking at the back, that is the left side bar.
5. Plug in the right angle USB-C cable. The plug sits in the pocket below the tablet. Lay the cable in the groove that runs down to the bottom edge.
6. Lay the lower back panel in its recess (bumps toward the tablet), then the upper one. Fix them with the 13 countersunk screws. Stop as soon as the heads are flush; PLA strips easily.
7. Wall: put two screws in the wall 192.3 mm apart, level, with the heads standing 4 to 5 mm off the wall. Put the heads into the round holes of the two keyholes and let the frame slide down 10 mm. When hung, the screws sit 111.2 mm below the top edge of the frame.
8. Shelf (optional): push the two legs into the angled sockets on the back of the lower half. The frame then leans back about 12 degrees, resting on its bottom back edge and the two leg feet.

## What is built in

- Small pads on the back of the lip touch only the black bezel glass, so the screen sits 1 mm off the frame.
- Flexible tongues with a bump in each back panel press the tablet gently forward (0.5 mm preload), so it does not rattle.
- Vent slots in both back panels, over the tablet only.
- Sound channels along the top and bottom of the tablet pocket with slots out through the top and bottom edges of the frame, so the four speakers and the top microphone are not blocked.
- A notch in the side bar gives access to the power and volume keys from the side.
- A flared hole in front of the camera so its view is not cut off (60 degree clear cone by default).
- Optional clearance for a clip-on wide angle phone lens: set `USE_LENS_CLEARANCE = True`.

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
| Your printer's fit | `PIN_HOLE_D`, `BOWTIE_CLR`, `LEG_SOCKET_CLR` | 4.3 mm, 0.12 mm, 0.2 mm | Print one pin and one key first if you want to be safe. |

Two more things to know: the light sensor sits somewhere in the bezel near the camera and may be covered, so turn off adaptive brightness and set brightness by hand. The microSD and SIM tray on the other long edge is covered by the frame; set it up before you mount the tablet.
