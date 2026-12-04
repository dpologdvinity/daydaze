# Architecture: small building from a footprint

Function: `architecture.py` `build_building(footprint, floors, style)`; styles townhouse (gable roof on 4-point footprints), office, shop. Material slots: 0 wall, 1 glass, 2 trim and roof. Raises ValueError on bad input. Score: about 6 (clean, reads as a building; no doors, no roof detail).

## Key insight

Experts build the facade as a repeating bay: width 2.4-4 m, floor height 3-3.6 m, window set into the wall with a 12-20 cm reveal (the recess shadow is what sells it), trim bands at floor lines, a distinct ground floor. They do it with Geometry Nodes (Instance on Points over the wall edges); the scripted bmesh version here makes the same layout deterministically and is easier to test. A GN setup is still the better choice when the user needs live parameters in the Blender UI.

## Chain

Per footprint edge (counter-clockwise, outside on the right): bays = round(length / bay_w); per bay per floor: four wall quads around the window rectangle (sill 0.9, window 1.1 x 1.6 for the townhouse), four reveal quads stepping back 0.15, one glass quad; 12 cm trim band protruding 6 cm at each floor line; roof is a flat slab or a 1.6 m gable. Each quad's winding is set from the wanted normal (never `recalc_normals` on an open mesh).

## Common mistakes

- Windows flush with the wall; one giant wall plane with a texture.
- Bay width not dividing the edge (windows cut by corners): round the bay count and stretch.
- Identical buildings: vary floors, style and footprint, and add `masonry.add_ground_grime`.

## Sources

- "How to Create Procedural Buildings | Blender Geometry Nodes | Procedural City", Cinematic Cookie - https://www.youtube.com/watch?v=hGgAEp-n0uk (no captions available; consulted by title)
- "Creating a procedural Building with Blender 3.0 Geometry Nodes", One Aspiring Artist - https://www.youtube.com/watch?v=tdO4yZ-enBw (not fetched)
