# Premagnetted Base: plan and design notes (Ticket #8)

## Why

Printed bases are usually solid, so there's nowhere to put a magnet underneath. Real bases are hollow
shells (~4 mm tall, ~2 mm of space under the top). Hollow and magnet-pocket STLs exist online, but each
has fixed magnet sizes and positions. This tool lets you make any base with any magnets, anywhere.

## What's built (v0.1)

| Area                                                                                                                                                                               | Status                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Base: round / oval / square / rect presets + Custom (bottom, top, height)                                                                                                          | done                                      |
| Top floor and side wall thickness, growing inwards (outside never changes)                                                                                                         | done, unit-tested                         |
| Magnets: list in the sidebar; size typed as `5x2` or `10x5x2` (block); name, X/Y, rotation (block), fit + depth clearance per magnet; centre / duplicate / delete; quick-add chips | done                                      |
| Drag magnets in the 3D view: horizontal plane only, 0.5 mm snap, clamped so the pocket stays inside the wall                                                                       | done, e2e-tested                          |
| Magnet mount: boss from the top floor to the ground side, pocket flush with the ground side                                                                                        | done, unit-tested                         |
| Reinforcement: none / spokes / ring + spokes / grid; flush or custom height                                                                                                        | done                                      |
| Checks: near wall, too big, too tall, overlap, thin walls                                                                                                                          | done                                      |
| Download STL / 3MF (top right), filename like `base-32mm-2x5x2.stl`                                                                                                                | done                                      |
| Share link (design in URL hash), print summary (size, volume, triangles, watertight)                                                                                               | done                                      |
| GitHub Pages workflow                                                                                                                                                              | done (needs Pages enabled + push to main) |

## Geometry

Z-up, z = 0 is the top face (on the print bed), z = H is the ground side. See `src/geometry/build.ts`.

```
outer   = hull(top outline @ 0, bottom outline @ H)
cavity  = hull(inner outline @ floor, inner outline @ H+)       inner = outer − wall / cos(slope)
shell   = outer − cavity
adds    = (bosses ∪ ribs) ∩ clip                                 clip = cavity + 0.15 mm, capped at H
solid   = (shell ∪ adds) − pockets                               pockets cut last
```

Defaults: floor 1.2, wall 1.2, magnet wall 1.0, fit clearance +0.2 (diameter), depth clearance +0.1.

## Open questions (to iterate on)

1. Should the design be refined in a Claude Design canvas (main editor, magnet list states,
   reinforcement picker, mobile)? Not done in this run: no design tool was available.
2. Flush ribs (stronger, may rock on uneven tables) vs slightly recessed by default?
3. Default tolerances for your printer/filament? A tolerance test-print export could help.
4. Extras: polarity marker, pry slot, honeycomb ribs, undo/redo, magnet patterns (ring of N).
5. Measure real bases with calipers: presets use the estimated top = bottom − 3.4 mm, height 4/5 mm.
