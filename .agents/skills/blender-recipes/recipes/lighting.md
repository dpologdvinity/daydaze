# Photographic lighting, camera, color

Functions: `lighting.py` `setup_lighting(style, target, scale)` (softbox, overcast, golden_hour), `setup_camera(focus, loc, target, focal, fstop)`, `setup_color(look, exposure, glare)`.

## Key insight

Big soft sources, not point lights; keep render values physical and correct with Exposure; use AgX so bright colors roll off instead of clipping (a "raw" workflow keeps saturation); long lens plus real DOF. Photoreal is mostly imperfection and scale: bevels, grime, uneven roughness (see the other recipes).

## Chain

- softbox: key area 2.5 m, 600 W, warm; rim 1.5 m, 400 W, cool; fill 4 m, 80 W; world color 0.04.
- overcast: one 8 m area light overhead 900 W plus a bright pale-blue world (strength 1.2).
- golden hour: Sun strength 4, angle 0.03 rad, color (1.0, 0.62, 0.32), blue world 0.7.
- Camera: sensor 36 mm, lens 85 mm, f/2.8, focus object on the subject; Film filter default.
- Color: view AgX, look `AgX - Medium High Contrast`, exposure 0.3; glare via compositor Glare node, type Bloom, strength 0.15, size 0.6 (restrained).

## Common mistakes

- Cranking light power instead of exposure; Standard view transform clipping to white.
- Tiny lights: harsh, CG shadows. Area size should be about the subject size.
- Glare strong enough to be obvious; DOF so shallow the subject is blurred.

## Sources

- "The Secret to Rendering Vibrant Colors with AgX in Blender is the Raw Workflow", CG Cookie - https://www.youtube.com/watch?v=hS7uaTquwWc
- "The Secret Ingredient to Photorealism", Blender Guru - https://www.youtube.com/watch?v=m9AT7H4GGrA
