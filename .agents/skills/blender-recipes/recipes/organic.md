# Organic forms with subdivision

Function: `organic.py` `build_gourd(seed, ribs, rib_depth, radius, squash)`: a ribbed gourd (cage under 700 verts) with a stem child object. Raises ValueError for ribs < 3. Score: about 6 (reads clearly as a pumpkin, smooth and plausible; the surface is too clean without displacement or a texture).

## Key insight

Keep the cage coarse and quad-dominant and let Subdivision Surface create the smoothness. A fast way to a base form is the "double subdiv" method: Mirror (bisect) first, then a Simple subsurf followed by a Catmull-Clark subsurf, both on-cage, then extrude/inset freely; you get all-quad topology to sculpt on later. Asymmetry (a low-frequency wobble) and a dimpled pole are what stop it looking like a math surface.

## Chain

UV sphere cage 40 x 14, each vertex: radius x (1 + rib_depth x cos(ribs x theta + phase) x (1 - |z|^3)) x wobble (4 random low-frequency terms, 4 percent); squash Z by 0.8, dimple the top and bottom poles; Subsurf levels 2, render 3; smooth shading; stem = tapered cone tilted 0.25 rad.

## Common mistakes

- A dense cage: smoothing and creases fight you. Poles with 5+ edges everywhere.
- No creases on hard edges (add crease weights where the form must stay sharp).
- Perfect symmetry; no displacement or surface noise before texturing.

## Sources

- "The easiest modeling technique? Blender Secrets" - https://www.youtube.com/watch?v=13UN1Lju5Hs (double subdiv method)
